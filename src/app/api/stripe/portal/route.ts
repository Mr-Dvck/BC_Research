import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getServiceSupabase } from "@/lib/supabase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a minute." },
      { status: 429 }
    );
  }

  let body: { email?: unknown };
  try {
    body = (await req.json()) as { email?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid billing email address." },
      { status: 400 }
    );
  }

  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      {
        ok: false,
        error: "Billing portal is not yet configured.",
      },
      { status: 503 }
    );
  }

  const sb = getServiceSupabase();
  const { data: subscriber, error: dbErr } = await sb
    .from("subscribers")
    .select("id, tier, status, stripe_customer_id, stripe_subscription_id")
    .eq("email", email)
    .maybeSingle();

  if (dbErr) {
    return NextResponse.json(
      { ok: false, error: "Could not look up billing profile." },
      { status: 500 }
    );
  }

  if (!subscriber || !subscriber.stripe_customer_id) {
    return NextResponse.json(
      {
        ok: false,
        error: "No Stripe billing profile found for that email address.",
      },
      { status: 404 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    req.headers.get("origin") ||
    "https://bcresearch.net";

  try {
    const stripe = new Stripe(secretKey);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: subscriber.stripe_customer_id as string,
      return_url: `${origin}/manage`,
    });

    return NextResponse.json({
      ok: true,
      url: portalSession.url,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not open Stripe Billing Portal.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
