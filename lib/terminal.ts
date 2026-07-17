import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";

/**
 * Hand a PaymentIntent to the reader, retrying transient timeouts.
 * Other reader errors propagate to the caller.
 */
export async function processOnReader(
  readerId: string,
  paymentIntentId: string,
  skipTipping: boolean
): Promise<Stripe.Terminal.Reader> {
  const stripe = getStripe();
  const tries = 3;
  for (let attempt = 1; ; attempt++) {
    try {
      return await stripe.terminal.readers.processPaymentIntent(readerId, {
        payment_intent: paymentIntentId,
        process_config: {
          skip_tipping: skipTipping,
          enable_customer_cancellation: true,
        },
      });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "terminal_reader_timeout" && attempt < tries) continue;
      throw err;
    }
  }
}
