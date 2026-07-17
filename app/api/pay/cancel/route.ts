import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";

export async function POST(request: Request) {
  const stripe = getStripe();
  const body = await request.json().catch(() => null);
  const readerId: string | undefined = body?.readerId;
  const paymentIntentId: string | undefined = body?.paymentIntentId;

  if (readerId) {
    // Clears the payment prompt and cart from the reader screen.
    await stripe.terminal.readers.cancelAction(readerId).catch(() => {});
  }

  if (paymentIntentId) {
    const intent = await stripe.paymentIntents
      .retrieve(paymentIntentId)
      .catch(() => null);
    const cancellable =
      intent &&
      ["requires_payment_method", "requires_confirmation", "requires_capture", "processing"].includes(
        intent.status
      );
    if (cancellable) {
      await stripe.paymentIntents.cancel(paymentIntentId).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true });
}
