import { NextResponse } from "next/server";
import { friendlyReaderError } from "@/lib/stripe";
import { processOnReader } from "@/lib/terminal";

/** Retry an existing PaymentIntent on the reader (e.g. after a decline). */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const readerId: string = body?.readerId;
  const paymentIntentId: string = body?.paymentIntentId;
  const skipTipping = Boolean(body?.skipTipping);

  if (!readerId || !paymentIntentId) {
    return NextResponse.json(
      { error: "Missing readerId or paymentIntentId" },
      { status: 400 }
    );
  }

  try {
    const reader = await processOnReader(readerId, paymentIntentId, skipTipping);
    return NextResponse.json({
      paymentIntentId,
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
