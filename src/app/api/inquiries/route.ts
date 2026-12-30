import { NextResponse } from "next/server";

const PAUSED_PAYLOAD = {
  ok: false,
  disabled: true,
  error:
    "Custom research briefs are currently paused. Join the waitlist on /pricing for updates.",
};

export async function GET() {
  return NextResponse.json(PAUSED_PAYLOAD, { status: 410 });
}

export async function POST() {
  return NextResponse.json(PAUSED_PAYLOAD, { status: 410 });
}
