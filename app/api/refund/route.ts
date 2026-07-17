import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";

export async function POST(request: Request) {
  const stripe = getStripe();
  const body = await request.json().catch(() => null);
  const paymentIntentId: string | undefined = body?.paymentIntentId;

  if (!paymentIntentId) {
    return NextResponse.json({ error: "Missing paymentIntentId" }, { status: 400 });
  }

  try {
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntentId,
    });
    return NextResponse.json({ ok: true, status: refund.status });
  } catch (err) {
    const message = (err as { message?: string }).message ?? "Refund failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
