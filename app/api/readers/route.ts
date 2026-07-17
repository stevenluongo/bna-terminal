import { NextResponse } from "next/server";
import { getStripe, isTestMode } from "@/lib/stripe";
import type { ReaderInfo } from "@/lib/types";

export async function GET() {
  const stripe = getStripe();
  const readers = await stripe.terminal.readers.list({ limit: 20 });

  const items: ReaderInfo[] = readers.data.map((r) => ({
    id: r.id,
    label: r.label ?? r.id,
    status: r.status ?? "unknown",
    deviceType: r.device_type,
  }));

  return NextResponse.json({ testMode: isTestMode(), readers: items });
}
