import { NextResponse } from "next/server";

const PAUSED_PAYLOAD = {
  ok: false,
  disabled: true,
  error:
    "Paid plans are currently paused while we build our initial 30-day baseline. Join the waitlist at /pricing for early access.",
};

export async function GET() {
  return NextResponse.json(PAUSED_PAYLOAD, { status: 410 });
}

export async function POST() {
  return NextResponse.json(PAUSED_PAYLOAD, { status: 410 });
}
