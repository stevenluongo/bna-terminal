import { NextResponse } from "next/server";
import { getStripe, isTestMode } from "@/lib/stripe";

const CARDS: Record<string, string> = {
  success: "4242424242424242",
  decline: "4000000000009995",
};

/** Test mode only: simulate a customer tapping a card on a simulated reader. */
export async function POST(request: Request) {
  if (!isTestMode()) {
    return NextResponse.json({ error: "Only available in test mode" }, { status: 403 });
  }
  const stripe = getStripe();
  const body = await request.json().catch(() => null);
  const readerId: string | undefined = body?.readerId;
  const scenario: string = body?.scenario === "decline" ? "decline" : "success";

  if (!readerId) {
    return NextResponse.json({ error: "Missing readerId" }, { status: 400 });
  }

  try {
    await stripe.testHelpers.terminal.readers.presentPaymentMethod(readerId, {
      type: "card_present",
      card_present: { number: CARDS[scenario] },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = (err as { message?: string }).message ?? "Simulation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
