import { NextResponse } from "next/server";
import Stripe from "stripe";

const TIER_CONFIG = {
  PRO: {
    name: "BC Research Signal — Pro Alerts",
    unitAmount: 4900,
    envPriceKey: "STRIPE_PRO_PRICE_ID",
  },
  TEAM: {
    name: "BC Research Signal — Team / Desk",
    unitAmount: 14900,
    envPriceKey: "STRIPE_TEAM_PRICE_ID",
  },
} as const;

export async function POST(req: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Stripe checkout is not yet configured. Add STRIPE_SECRET_KEY (tbchappell803 account) to enable billing.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      tier?: unknown;
      email?: unknown;
    };

    const rawTier =
      typeof body.tier === "string" ? body.tier.trim().toUpperCase() : "PRO";
    if (rawTier !== "PRO" && rawTier !== "TEAM") {
      return NextResponse.json(
        { ok: false, error: "Tier must be PRO or TEAM." },
        { status: 400 }
      );
    }

    const email =
      typeof body.email === "string" && body.email.includes("@")
        ? body.email.trim().toLowerCase()
        : undefined;

    const stripe = new Stripe(secretKey);
    const cfg = TIER_CONFIG[rawTier];
    const configuredPriceId = process.env[cfg.envPriceKey]?.trim();

    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
      req.headers.get("origin") ||
      "https://bcresearch.net";

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem =
      configuredPriceId
        ? { price: configuredPriceId, quantity: 1 }
        : {
            price_data: {
              currency: "usd",
              product_data: {
                name: cfg.name,
                description:
                  rawTier === "TEAM"
                    ? "Unlimited watchlists, webhook alerts, derived signal API access"
                    : "Real-time watchlist alerts (up to 25 companies), 90d dept breakdowns, SEC 8-K + WARN feed",
              },
              unit_amount: cfg.unitAmount,
              recurring: { interval: "month" },
            },
            quantity: 1,
          };

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [lineItem],
      customer_email: email,
      metadata: {
        tier: rawTier,
        source: "bcresearch.net",
      },
      subscription_data: {
        metadata: {
          tier: rawTier,
        },
      },
      success_url: `${origin}/pricing?checkout=success&tier=${rawTier}`,
      cancel_url: `${origin}/pricing?checkout=canceled`,
    });

    return NextResponse.json({ ok: true, url: session.url, sessionId: session.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to initialize checkout.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
