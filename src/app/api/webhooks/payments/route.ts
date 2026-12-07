import { NextRequest, NextResponse } from "next/server";
import { InvoiceStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifyHmacTimingSafe } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { NotificationService } from "@/lib/notifications";

/**
 * Idempotent payment webhook endpoint supporting Razorpay & Stripe-compatible signatures
 * verified via crypto.timingSafeEqual.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`webhook:payments:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const rawBody = await req.text();
  const rzpSignature = req.headers.get("x-razorpay-signature");
  const stripeSignature = req.headers.get("stripe-signature");

  const rzpSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "rzp_webhook_hmac_secret_key";
  const stripeSecret = process.env.STRIPE_WEBHOOK_SECRET || "whsec_sandbox_secret";

  let verified = false;
  if (rzpSignature) {
    verified = verifyHmacTimingSafe(rawBody, rzpSignature, rzpSecret);
  } else if (stripeSignature) {
    verified = verifyHmacTimingSafe(rawBody, stripeSignature, stripeSecret);
  }

  if (!verified) {
    return NextResponse.json({ error: "Invalid webhook HMAC signature" }, { status: 401 });
  }

  let event: {
    id?: string;
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          method?: string;
        };
      };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const eventId = event.id || req.headers.get("x-razorpay-event-id") || undefined;
  const eventType = event.event || "payment.captured";
  const entity = event.payload?.payment?.entity;

  if (!entity?.order_id) {
    return NextResponse.json({ received: true, ignored: "Missing order_id" });
  }

  // Idempotency check by webhookEventId
  if (eventId) {
    const existingEvent = await prisma.paymentOrder.findUnique({
      where: { webhookEventId: eventId },
    });
    if (existingEvent) {
      return NextResponse.json({ received: true, idempotentDuplicate: true });
    }
  }

  const order = await prisma.paymentOrder.findUnique({
    where: { gatewayOrderId: entity.order_id },
    include: {
      invoice: true,
      student: { include: { user: { select: { name: true, email: true } } } },
    },
  });

  if (!order) {
    return NextResponse.json({ received: true, ignored: "Order not found" });
  }

  if (eventType === "payment.failed") {
    if (order.status !== PaymentStatus.CAPTURED) {
      await prisma.paymentOrder.update({
        where: { id: order.id },
        data: {
          status: PaymentStatus.FAILED,
          webhookEventId: eventId,
        },
      });
    }
    return NextResponse.json({ received: true, status: "FAILED" });
  }

  if (eventType === "payment.captured") {
    if (order.status === PaymentStatus.CAPTURED) {
      return NextResponse.json({ received: true, idempotentDuplicate: true });
    }

    const paidInr = Math.round((entity.amount ?? order.amountInPaise) / 100);
    const receiptNumber = `RCPT-WH-2026-${Date.now().toString().slice(-6)}`;

    await prisma.$transaction(async (tx) => {
      await tx.paymentOrder.update({
        where: { id: order.id },
        data: {
          gatewayPaymentId: entity.id ?? `pay_wh_${Date.now()}`,
          status: PaymentStatus.CAPTURED,
          method: entity.method?.toUpperCase() || "UPI",
          receiptNumber,
          webhookEventId: eventId,
          signatureVerified: true,
          paidAt: new Date(),
        },
      });

      const newPaid = order.invoice.paidAmount + paidInr;
      await tx.feeInvoice.update({
        where: { id: order.invoiceId },
        data: {
          paidAmount: newPaid,
          status: newPaid >= order.invoice.totalAmount ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL,
        },
      });
    });

    await NotificationService.triggerPaymentReceipt({
      studentName: order.student.user.name,
      enrollmentNo: order.student.enrollmentNo,
      studentEmail: order.student.user.email,
      guardianPhone: order.student.guardianPhone,
      receiptNumber,
      invoiceNumber: order.invoice.invoiceNumber,
      amountInr: paidInr,
      method: entity.method?.toUpperCase() || "UPI",
    });

    return NextResponse.json({ received: true, status: "CAPTURED", receiptNumber });
  }

  return NextResponse.json({ received: true });
}
