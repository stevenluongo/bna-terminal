import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import type { ProductItem } from "@/lib/types";

export async function GET() {
  const stripe = getStripe();
  const products = await stripe.products.list({
    active: true,
    limit: 100,
    expand: ["data.default_price"],
  });

  const items: ProductItem[] = [];
  for (const product of products.data) {
    const price = product.default_price;
    if (!price || typeof price === "string") continue;
    if (price.unit_amount == null || !price.active) continue;
    items.push({
      id: product.id,
      name: product.name,
      priceId: price.id,
      unitAmount: price.unit_amount,
      currency: price.currency,
      image: product.images?.[0] ?? null,
    });
  }

  items.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json(items);
}
