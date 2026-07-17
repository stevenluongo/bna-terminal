import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";

/** Send (or resend) an email receipt for a completed payment. */
export async function POST(request: Request) {
  const stripe = getStripe();
  const body = await request.json().catch(() => null);
  const paymentIntentId: string | undefined = body?.paymentIntentId;
  const email: string | undefined =
    typeof body?.email === "string" && body.email.includes("@")
      ? body.email.trim()
      : undefined;

  if (!paymentIntentId || !email) {
    return NextResponse.json(
      { error: "Missing paymentIntentId or valid email" },
      { status: 400 }
    );
  }

  try {
    // Setting receipt_email on the charge after payment triggers Stripe to
    // send the receipt (PaymentIntents can't be updated once succeeded).
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ["latest_charge"],
    });
    const charge = intent.latest_charge as Stripe.Charge | null;
    if (!charge) {
      return NextResponse.json(
        { error: "No completed charge found for this payment" },
        { status: 400 }
      );
    }
    await stripe.charges.update(charge.id, { receipt_email: email });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = (err as { message?: string }).message ?? "Could not send receipt";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
