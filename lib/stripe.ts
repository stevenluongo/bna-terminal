import Stripe from "stripe";

let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
    client = new Stripe(key);
  }
  return client;
}

export function isTestMode(): boolean {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

export const APP_METADATA = { app: "bna-terminal" };

export function friendlyReaderError(err: unknown): {
  message: string;
  code: string;
  status: number;
} {
  const e = err as { code?: string; message?: string };
  switch (e.code) {
    case "terminal_reader_offline":
      return {
        code: e.code,
        status: 502,
        message:
          "The reader is offline. Check that it's powered on and connected to Wi-Fi.",
      };
    case "terminal_reader_busy":
      return {
        code: e.code,
        status: 409,
        message: "The reader is busy with another payment. Try again in a moment.",
      };
    case "terminal_reader_timeout":
      return {
        code: e.code,
        status: 504,
        message: "The reader didn't respond in time. Check its connection and retry.",
      };
    case "intent_invalid_state":
      return {
        code: e.code,
        status: 409,
        message:
          "This payment is no longer in a chargeable state. Check the Transactions page.",
      };
    default:
      return {
        code: e.code ?? "unknown",
        status: 500,
        message: e.message ?? "Something went wrong talking to Stripe.",
      };
  }
}
