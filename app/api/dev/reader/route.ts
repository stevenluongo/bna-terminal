import { NextResponse } from "next/server";
import { getStripe, isTestMode } from "@/lib/stripe";

/** Test mode only: create a simulated WisePOS E reader (and a location for it). */
export async function POST() {
  if (!isTestMode()) {
    return NextResponse.json({ error: "Only available in test mode" }, { status: 403 });
  }
  const stripe = getStripe();

  const locations = await stripe.terminal.locations.list({ limit: 1 });
  const location =
    locations.data[0] ??
    (await stripe.terminal.locations.create({
      display_name: "Test Gym",
      address: {
        line1: "123 Main St",
        city: "San Francisco",
        state: "CA",
        country: "US",
        postal_code: "94105",
      },
    }));

  const reader = await stripe.terminal.readers.create({
    location: location.id,
    label: "Simulated WisePOS E",
    registration_code: "simulated-wpe",
  });

  return NextResponse.json({ id: reader.id, label: reader.label });
}
