import { NextResponse } from "next/server";

const DISABLED_PAYLOAD = {
  ok: false,
  disabled: true,
  error:
    "Self-serve billing portal is disabled while paid plans are paused. When paid plans launch, billing management will use Stripe's hosted customer portal login link with email verification.",
};

export async function GET() {
  return NextResponse.json(DISABLED_PAYLOAD, { status: 410 });
}

export async function POST() {
  return NextResponse.json(DISABLED_PAYLOAD, { status: 410 });
}
