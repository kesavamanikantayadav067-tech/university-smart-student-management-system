import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPaymentAdapter, PaymentConfigurationError } from "@/lib/payments";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

const createOrderSchema = z.object({
  invoiceId: z.string().min(1),
  amountInr: z.number().positive(),
  provider: z.enum(["RAZORPAY", "STRIPE"]).optional().default("RAZORPAY"),
  method: z.enum(["UPI", "CARD", "NETBANKING"]).optional().default("UPI"),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`pay-order:${session.user.id}:${ip}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again shortly." }, { status: 429 });
  }

  const parsed = createOrderSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid order request" },
      { status: 400 }
    );
  }

  const invoice = await prisma.feeInvoice.findUnique({
    where: { id: parsed.data.invoiceId },
    include: {
      university: {
        select: {
          razorpayKeyId: true,
          razorpayKeySecret: true,
          stripePublishableKey: true,
          stripeSecretKey: true,
        },
      },
      student: {
        include: { user: { select: { name: true, email: true } } },
      },
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
  await assertTenantOwnership(invoice.universityId, tenant.universityId, session.user, "Payment.CreateOrder");

  if (session.user.role === "STUDENT" && session.user.studentId !== invoice.studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const balanceInr = Math.max(0, invoice.totalAmount - invoice.paidAmount);
  if (balanceInr <= 0) {
    return NextResponse.json({ error: "Invoice is already fully paid" }, { status: 400 });
  }

  const payableInr = Math.min(parsed.data.amountInr, balanceInr);
  const amountInPaise = Math.round(payableInr * 100);
  const adapter = getPaymentAdapter(parsed.data.provider);

  try {
    const gwOrder = await adapter.createOrder({
      amountInPaise,
      currency: "INR",
      receiptRef: invoice.invoiceNumber,
      notes: {
        invoiceNumber: invoice.invoiceNumber,
        enrollmentNo: invoice.student.enrollmentNo,
        universityId: tenant.universityId,
      },
      credentials: invoice.university,
    });

    const paymentOrder = await prisma.paymentOrder.create({
      data: {
        universityId: tenant.universityId,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        gatewayProvider: gwOrder.provider,
        gatewayOrderId: gwOrder.gatewayOrderId,
        amountInPaise: gwOrder.amountInPaise,
        currency: gwOrder.currency,
        method: parsed.data.method,
        metadata: {
          createdBy: session.user.email,
        },
      },
    });

    return NextResponse.json({
      orderId: paymentOrder.id,
      gatewayOrderId: gwOrder.gatewayOrderId,
      gatewayProvider: gwOrder.provider,
      amountInPaise: gwOrder.amountInPaise,
      amountInr: payableInr,
      currency: gwOrder.currency,
      publicKey: gwOrder.publicKey,
      student: {
        name: invoice.student.user.name,
        email: invoice.student.user.email,
        enrollmentNo: invoice.student.enrollmentNo,
      },
    });
  } catch (err) {
    if (err instanceof PaymentConfigurationError) {
      return NextResponse.json({ error: err.message, notConfigured: true }, { status: 400 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment initialization failed" },
      { status: 500 }
    );
  }
}
