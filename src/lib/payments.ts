import { PaymentGatewayProvider } from "@prisma/client";
import { verifyHmacTimingSafe } from "@/lib/crypto";

export interface GatewayCredentials {
  razorpayKeyId?: string | null;
  razorpayKeySecret?: string | null;
  stripePublishableKey?: string | null;
  stripeSecretKey?: string | null;
}

export interface CreateOrderInput {
  amountInPaise: number;
  currency: string;
  receiptRef: string;
  notes?: Record<string, string>;
  credentials?: GatewayCredentials;
}

export interface GatewayOrderResult {
  provider: PaymentGatewayProvider;
  gatewayOrderId: string;
  amountInPaise: number;
  currency: string;
  publicKey: string;
}

function resolveRazorpayCreds(creds?: GatewayCredentials) {
  const keyId = creds?.razorpayKeyId?.trim() || process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = creds?.razorpayKeySecret?.trim() || process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const configured = Boolean(keyId && keySecret && !keyId.includes("sandbox_demo"));
  return { keyId, keySecret, configured };
}

function resolveStripeCreds(creds?: GatewayCredentials) {
  const pubKey =
    creds?.stripePublishableKey?.trim() || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "";
  const secretKey = creds?.stripeSecretKey?.trim() || process.env.STRIPE_SECRET_KEY?.trim() || "";
  const configured = Boolean(secretKey);
  return { pubKey, secretKey, configured };
}

export class PaymentConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentConfigurationError";
  }
}

export const razorpayAdapter = {
  provider: PaymentGatewayProvider.RAZORPAY,

  isConfigured(creds?: GatewayCredentials): boolean {
    return resolveRazorpayCreds(creds).configured;
  },

  async createOrder(input: CreateOrderInput): Promise<GatewayOrderResult> {
    const { keyId, keySecret, configured } = resolveRazorpayCreds(input.credentials);
    if (!configured) {
      throw new PaymentConfigurationError(
        "Razorpay merchant credentials are not configured for this university. Configure Razorpay keys in University Settings or use verified offline DD/NEFT/Cash payment via the Accounts Officer."
      );
    }

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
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

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }

    const order = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      provider: this.provider,
      gatewayOrderId: order.id,
      amountInPaise: order.amount,
      currency: order.currency,
      publicKey: keyId,
    };
  },

  verifySignature(payload: string, signature: string, creds?: GatewayCredentials): boolean {
    const { keySecret, configured } = resolveRazorpayCreds(creds);
    if (!configured) return false;
    return verifyHmacTimingSafe(payload, signature, keySecret);
  },
};

export const stripeAdapter = {
  provider: PaymentGatewayProvider.STRIPE,

  isConfigured(creds?: GatewayCredentials): boolean {
    return resolveStripeCreds(creds).configured;
  },

  async createOrder(input: CreateOrderInput): Promise<GatewayOrderResult> {
    const { pubKey, secretKey, configured } = resolveStripeCreds(input.credentials);
    if (!configured) {
      throw new PaymentConfigurationError(
        "Stripe secret key is not configured for this university. Configure Stripe keys in University Settings or use verified offline DD/NEFT/Cash payment via the Accounts Officer."
      );
    }

    const body = new URLSearchParams({
      amount: String(input.amountInPaise),
      currency: input.currency.toLowerCase(),
      "metadata[receipt]": input.receiptRef,
    });
    const res = await fetch("https://api.stripe.com/v1/payment_intents", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Stripe PaymentIntent creation failed: ${errText}`);
    }

    const intent = (await res.json()) as { id: string; amount: number; currency: string };
    return {
      provider: this.provider,
      gatewayOrderId: intent.id,
      amountInPaise: intent.amount,
      currency: intent.currency.toUpperCase(),
      publicKey: pubKey,
    };
  },

  verifySignature(payload: string, signatureHeader: string, creds?: GatewayCredentials): boolean {
    const secret = process.env.STRIPE_WEBHOOK_SECRET || resolveStripeCreds(creds).secretKey;
    if (!secret) return false;
    return verifyHmacTimingSafe(payload, signatureHeader, secret);
  },
};

export function getPaymentAdapter(provider?: string) {
  if (provider?.toUpperCase() === "STRIPE") {
    return stripeAdapter;
  }
  return razorpayAdapter;
}
