import { NextResponse } from "next/server";
import { APP_METADATA, friendlyReaderError, getStripe } from "@/lib/stripe";
import { processOnReader } from "@/lib/terminal";
import type { CartLineInput } from "@/lib/types";

const MIN_CHARGE_CENTS = 50;

type ResolvedLine = {
  description: string;
  unitAmount: number;
  quantity: number;
  currency: string | null;
};

export async function POST(request: Request) {
  const stripe = getStripe();
  const body = await request.json().catch(() => null);

  const readerId: string = body?.readerId;
  const lines: CartLineInput[] = Array.isArray(body?.lines) ? body.lines : [];
  const email: string | undefined =
    typeof body?.email === "string" && body.email.includes("@")
      ? body.email.trim()
      : undefined;
  const skipTipping = Boolean(body?.skipTipping);

  if (!readerId || typeof readerId !== "string") {
    return NextResponse.json({ error: "Missing readerId" }, { status: 400 });
  }
  if (lines.length === 0) {
    return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
  }

  // Recompute every catalog amount from Stripe — client amounts are only
  // trusted for explicit custom lines.
  const resolved: ResolvedLine[] = [];
  for (const line of lines) {
    const quantity = Number.isInteger(line.quantity) && line.quantity > 0
      ? Math.min(line.quantity, 99)
      : 1;
    if (line.priceId) {
      const price = await stripe.prices.retrieve(line.priceId, {
        expand: ["product"],
      });
      if (price.unit_amount == null) {
        return NextResponse.json(
          { error: `Price ${line.priceId} has no fixed amount` },
          { status: 400 }
        );
      }
      const product = price.product;
      const name =
        typeof product === "object" && product !== null && !product.deleted
          ? product.name
          : "Item";
      resolved.push({
        description: name,
        unitAmount: price.unit_amount,
        quantity,
        currency: price.currency,
      });
    } else {
      const amount = Number(line.amount);
      if (!Number.isInteger(amount) || amount <= 0 || amount > 99999999) {
        return NextResponse.json(
          { error: "Custom amount must be a positive number" },
          { status: 400 }
        );
      }
      resolved.push({
        description: (line.name || "Custom amount").slice(0, 100),
        unitAmount: amount,
        quantity,
        currency: null,
      });
    }
  }

  const currency = resolved.find((l) => l.currency)?.currency ?? "usd";
  if (resolved.some((l) => l.currency && l.currency !== currency)) {
    return NextResponse.json(
      { error: "All items in a sale must use the same currency" },
      { status: 400 }
    );
  }

  const total = resolved.reduce((sum, l) => sum + l.unitAmount * l.quantity, 0);
  if (total < MIN_CHARGE_CENTS) {
    return NextResponse.json(
      { error: "Total must be at least $0.50" },
      { status: 400 }
    );
  }

  try {
    // Show the itemized cart on the reader before the payment prompt.
    await stripe.terminal.readers.setReaderDisplay(readerId, {
      type: "cart",
      cart: {
        currency,
        total,
        line_items: resolved.map((l) => ({
          description: l.description,
          amount: l.unitAmount * l.quantity,
          quantity: l.quantity,
        })),
      },
    });

    const intent = await stripe.paymentIntents.create({
      amount: total,
      currency,
      payment_method_types: ["card_present"],
      capture_method: "automatic",
      description: "BNA Terminal sale",
      metadata: APP_METADATA,
      ...(email ? { receipt_email: email } : {}),
    });

    const reader = await processOnReader(readerId, intent.id, skipTipping);
    return NextResponse.json({
      paymentIntentId: intent.id,
      readerId: reader.id,
      status: reader.action?.status ?? "in_progress",
    });
  } catch (err) {
    const friendly = friendlyReaderError(err);
    return NextResponse.json(
      { error: friendly.message, code: friendly.code },
      { status: friendly.status }
    );
  }
}
