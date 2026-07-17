import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import type { PaymentStatus } from "@/lib/types";

export async function GET(request: Request) {
  const stripe = getStripe();
  const { searchParams } = new URL(request.url);
  const paymentIntentId = searchParams.get("pi");
  if (!paymentIntentId) {
    return NextResponse.json({ error: "Missing pi" }, { status: 400 });
  }

  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);

  const declined =
    intent.status === "requires_payment_method" &&
    intent.last_payment_error != null;

  const status: PaymentStatus = {
    id: intent.id,
    status: intent.status,
    amount: intent.amount,
    tipAmount: intent.amount_details?.tip?.amount ?? null,
    declined,
    declineMessage: declined
      ? intent.last_payment_error?.message ?? "The card was declined."
      : null,
  };
  return NextResponse.json(status);
}
