import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import type { TransactionItem } from "@/lib/types";

export async function GET() {
  const stripe = getStripe();
  // Only sales made through this app (tagged via metadata at creation).
  const result = await stripe.paymentIntents.search({
    query: "metadata['app']:'bna-terminal'",
    limit: 30,
    expand: ["data.latest_charge"],
  });

  const items: TransactionItem[] = result.data.map((intent) => {
    const charge = intent.latest_charge as Stripe.Charge | null;
    const cardPresent = charge?.payment_method_details?.card_present;
    return {
      id: intent.id,
      amount: intent.amount,
      tipAmount: intent.amount_details?.tip?.amount ?? null,
      status: intent.status,
      created: intent.created,
      description: intent.description,
      last4: cardPresent?.last4 ?? null,
      brand: cardPresent?.brand ?? null,
      refunded: Boolean(charge?.refunded),
      receiptEmail: charge?.receipt_email ?? intent.receipt_email ?? null,
    };
  });

  return NextResponse.json(items);
}
