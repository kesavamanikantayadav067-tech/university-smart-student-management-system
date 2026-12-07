import crypto from "node:crypto";
import { PaymentGatewayProvider } from "@prisma/client";
import { verifyHmacTimingSafe } from "@/lib/crypto";

export interface CreateOrderInput {
  amountInPaise: number;
  currency: string;
  receiptRef: string;
  notes?: Record<string, string>;
}

export interface GatewayOrderResult {
  provider: PaymentGatewayProvider;
  gatewayOrderId: string;
  amountInPaise: number;
  currency: string;
  isSandbox: boolean;
  publicKey: string;
}

export interface PaymentGatewayAdapter {
  provider: PaymentGatewayProvider;
  createOrder(input: CreateOrderInput): Promise<GatewayOrderResult>;
  verifySignature(payload: string, signature: string): boolean;
}

class RazorpayAdapter implements PaymentGatewayAdapter {
  provider = PaymentGatewayProvider.RAZORPAY;

  private get keyId() {
    return process.env.RAZORPAY_KEY_ID || "rzp_test_sandbox_demo";
  }

  private get keySecret() {
    return process.env.RAZORPAY_KEY_SECRET || "rzp_test_sandbox_secret_key";
  }

  private isLiveConfigured() {
    return (
      Boolean(process.env.RAZORPAY_KEY_ID) &&
      Boolean(process.env.RAZORPAY_KEY_SECRET) &&
      !this.keyId.includes("sandbox_demo")
    );
  }

  async createOrder(input: CreateOrderInput): Promise<GatewayOrderResult> {
    if (this.isLiveConfigured()) {
      const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
      const res = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amountInPaise,
          currency: input.currency,
          receipt: input.receiptRef,
          notes: input.notes ?? {},
        }),
      });
      if (res.ok) {
        const order = (await res.json()) as { id: string; amount: number; currency: string };
        return {
          provider: this.provider,
          gatewayOrderId: order.id,
          amountInPaise: order.amount,
          currency: order.currency,
          isSandbox: false,
          publicKey: this.keyId,
        };
      }
    }

    const randomHex = crypto.randomBytes(6).toString("hex");
    return {
      provider: this.provider,
      gatewayOrderId: `order_rzp_${randomHex}`,
      amountInPaise: input.amountInPaise,
      currency: input.currency,
      isSandbox: true,
      publicKey: this.keyId,
    };
  }

  verifySignature(payload: string, signature: string): boolean {
    return verifyHmacTimingSafe(payload, signature, this.keySecret);
  }

  computeSandboxCheckoutSignature(orderId: string, paymentId: string): string {
    return crypto
      .createHmac("sha256", this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
  }
}

class StripeCompatibleAdapter implements PaymentGatewayAdapter {
  provider = PaymentGatewayProvider.STRIPE;

  private get secretKey() {
    return process.env.STRIPE_SECRET_KEY || "sk_test_sandbox_secret";
  }

  async createOrder(input: CreateOrderInput): Promise<GatewayOrderResult> {
    if (process.env.STRIPE_SECRET_KEY) {
      const body = new URLSearchParams({
        amount: String(input.amountInPaise),
        currency: input.currency.toLowerCase(),
        "metadata[receipt]": input.receiptRef,
      });
      const res = await fetch("https://api.stripe.com/v1/payment_intents", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
      });
      if (res.ok) {
        const intent = (await res.json()) as { id: string; amount: number; currency: string };
        return {
          provider: this.provider,
          gatewayOrderId: intent.id,
          amountInPaise: intent.amount,
          currency: intent.currency.toUpperCase(),
          isSandbox: false,
          publicKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "pk_test_sandbox",
        };
      }
    }

    return {
      provider: this.provider,
      gatewayOrderId: `pi_stripe_${crypto.randomBytes(6).toString("hex")}`,
      amountInPaise: input.amountInPaise,
      currency: input.currency,
      isSandbox: true,
      publicKey: "pk_test_sandbox",
    };
  }

  verifySignature(payload: string, signatureHeader: string): boolean {
    const secret = process.env.STRIPE_WEBHOOK_SECRET || this.secretKey;
    return verifyHmacTimingSafe(payload, signatureHeader, secret);
  }
}

export const razorpayAdapter = new RazorpayAdapter();
export const stripeAdapter = new StripeCompatibleAdapter();

export function getPaymentAdapter(provider?: string): PaymentGatewayAdapter {
  if (provider?.toUpperCase() === "STRIPE") {
    return stripeAdapter;
  }
  return razorpayAdapter;
}
