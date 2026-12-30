import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getServiceSupabase } from "@/lib/supabase";
import type { SubscriberTier } from "@/lib/types";

function getAllowlistedPriceIds(): Set<string> {
  return new Set(
    [
      process.env.STRIPE_PRO_PRICE_ID?.trim(),
      process.env.STRIPE_PRICE_ID_PRO?.trim(),
      process.env.STRIPE_TEAM_PRICE_ID?.trim(),
      process.env.STRIPE_PRICE_ID_TEAM?.trim(),
    ].filter((id): id is string => Boolean(id))
  );
}

function hasBcResearchMetadata(meta?: Stripe.Metadata | null): boolean {
  if (!meta) return false;
  const source = (meta.source || "").trim().toLowerCase();
  const app = (meta.app || "").trim().toLowerCase();
  return source === "bcresearch.net" || app === "bc-research-intel";
}

function hasBcResearchPrice(items?: Stripe.SubscriptionItem[] | null): boolean {
  if (!items || items.length === 0) return false;
  const allowlistedIds = getAllowlistedPriceIds();
  for (const item of items) {
    const price = item.price;
    if (!price) continue;
    if (allowlistedIds.has(price.id)) return true;
    const lookupKey = (price.lookup_key || "").trim().toLowerCase();
    if (lookupKey.startsWith("bc_intel_")) return true;
  }
  return false;
}

function isBcResearchCheckoutSession(
  session: Stripe.Checkout.Session,
  subscriptionObj: Stripe.Subscription | null
): boolean {
  if (hasBcResearchMetadata(session.metadata)) return true;
  if (hasBcResearchMetadata(subscriptionObj?.metadata)) return true;
  if (hasBcResearchPrice(subscriptionObj?.items?.data)) return true;
  return false;
}

function isBcResearchSubscription(sub: Stripe.Subscription): boolean {
  if (hasBcResearchMetadata(sub.metadata)) return true;
  if (hasBcResearchPrice(sub.items?.data)) return true;
  return false;
}

function resolveTierFromMetadata(
  meta?: Stripe.Metadata | null
): SubscriberTier | null {
  const raw = (meta?.tier || meta?.plan || "").trim().toUpperCase();
  if (raw === "TEAM") return "TEAM";
  if (raw === "PRO") return "PRO";
  return null;
}

function resolveTierFromPrice(
  price?: Stripe.Price | null
): SubscriberTier | null {
  if (!price) return null;

  const teamIds = [
    process.env.STRIPE_PRICE_ID_TEAM?.trim(),
    process.env.STRIPE_TEAM_PRICE_ID?.trim(),
  ].filter(Boolean);
  const proIds = [
    process.env.STRIPE_PRICE_ID_PRO?.trim(),
    process.env.STRIPE_PRO_PRICE_ID?.trim(),
  ].filter(Boolean);

  if (teamIds.includes(price.id)) return "TEAM";
  if (proIds.includes(price.id)) return "PRO";

  const lookupKey = (price.lookup_key || "").trim().toLowerCase();
  if (lookupKey === "bc_intel_team_monthly") return "TEAM";
  if (lookupKey === "bc_intel_pro_monthly") return "PRO";

  return resolveTierFromMetadata(price.metadata);
}

function resolveTierFromSubscription(
  sub?: Stripe.Subscription | null,
  fallbackMeta?: Stripe.Metadata | null
): SubscriberTier {
  if (sub?.items?.data) {
    for (const item of sub.items.data) {
      const fromPrice = resolveTierFromPrice(item.price);
      if (fromPrice) return fromPrice;
    }
  }

  return (
    resolveTierFromMetadata(sub?.metadata) ??
    resolveTierFromMetadata(fallbackMeta) ??
    "PRO"
  );
}

function mapSubscriptionState(sub: Stripe.Subscription): {
  status: "active" | "past_due" | "canceled";
  tier: SubscriberTier;
} {
  if (sub.status === "active" || sub.status === "trialing") {
    return {
      status: "active",
      tier: resolveTierFromSubscription(sub),
    };
  }
  if (sub.status === "past_due") {
    return {
      status: "past_due",
      tier: resolveTierFromSubscription(sub),
    };
  }
  return {
    status: "canceled",
    tier: "FREE",
  };
}

async function fetchCustomerEmail(
  stripe: Stripe,
  customerId: string
): Promise<string | null> {
  try {
    const customer = await stripe.customers.retrieve(customerId);
    if (!customer.deleted && customer.email) {
      return customer.email.trim().toLowerCase();
    }
  } catch {
    // Ignore retrieve errors (e.g., synthetic test IDs)
  }
  return null;
}

export async function POST(req: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!secretKey || !webhookSecret) {
    return NextResponse.json(
      { ok: false, error: "Stripe webhook secrets are not configured." },
      { status: 503 }
    );
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json(
      { ok: false, error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  const rawBody = await req.text();
  const stripe = new Stripe(secretKey);

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  const sb = getServiceSupabase();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerId =
        typeof session.customer === "string"
          ? session.customer
          : session.customer?.id ?? null;
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id ?? null;

      if (session.mode !== "subscription" && !subscriptionId) {
        break;
      }

      let email = (
        session.customer_details?.email ||
        session.customer_email ||
        ""
      )
        .trim()
        .toLowerCase();

      if (!email && customerId) {
        email = (await fetchCustomerEmail(stripe, customerId)) ?? "";
      }
      if (!email) break;

      let subscriptionObj: Stripe.Subscription | null = null;
      if (subscriptionId) {
        try {
          subscriptionObj = await stripe.subscriptions.retrieve(subscriptionId, {
            expand: ["items.data.price"],
          });
        } catch {
          subscriptionObj = null;
        }
      }

      if (!isBcResearchCheckoutSession(session, subscriptionObj)) {
        return NextResponse.json({
          ok: true,
          ignored: true,
          reason: "non_bc_research_event",
        });
      }

      const resolvedState = subscriptionObj
        ? mapSubscriptionState(subscriptionObj)
        : {
            status: "active" as const,
            tier: resolveTierFromSubscription(null, session.metadata),
          };

      const { data: subscriberRow, error: upsertSubErr } = await sb
        .from("subscribers")
        .upsert(
          {
            email,
            tier: resolvedState.tier,
            stripe_customer_id: customerId,
            stripe_subscription_id: subscriptionId,
            status: resolvedState.status,
          },
          { onConflict: "email" }
        )
        .select("id")
        .single();

      if (upsertSubErr) {
        return NextResponse.json(
          { ok: false, error: "Failed to persist subscriber state." },
          { status: 500 }
        );
      }

      const companySlug = (
        session.metadata?.company_slug ||
        subscriptionObj?.metadata?.company_slug ||
        ""
      )
        .trim()
        .toLowerCase();

      if (
        companySlug &&
        subscriberRow?.id &&
        resolvedState.status !== "canceled"
      ) {
        const { data: company, error: companyErr } = await sb
          .from("companies")
          .select("id")
          .eq("slug", companySlug)
          .eq("is_active", true)
          .maybeSingle();

        if (companyErr) {
          return NextResponse.json(
            { ok: false, error: "Failed to resolve watchlist company." },
            { status: 500 }
          );
        }

        if (company?.id) {
          const { error: watchErr } = await sb.from("watchlists").upsert(
            {
              subscriber_id: subscriberRow.id as number,
              company_id: company.id as number,
            },
            { onConflict: "subscriber_id,company_id" }
          );
          if (watchErr) {
            return NextResponse.json(
              { ok: false, error: "Failed to persist watchlist entry." },
              { status: 500 }
            );
          }
        }
      }
      break;
    }

    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId =
        typeof sub.customer === "string" ? sub.customer : sub.customer.id;

      if (!isBcResearchSubscription(sub)) {
        const { data: existing, error: existingErr } = await sb
          .from("subscribers")
          .select("id")
          .eq("stripe_subscription_id", sub.id)
          .maybeSingle();

        if (existingErr) {
          return NextResponse.json(
            { ok: false, error: "Failed to check existing subscriber." },
            { status: 500 }
          );
        }
        if (!existing) {
          return NextResponse.json({
            ok: true,
            ignored: true,
            reason: "non_bc_research_event",
          });
        }
      }

      const { status: mappedStatus, tier } = mapSubscriptionState(sub);

      const updatePayload = {
        tier,
        stripe_subscription_id: sub.id,
        stripe_customer_id: customerId,
        status: mappedStatus,
      };

      const { data: bySub, error: bySubErr } = await sb
        .from("subscribers")
        .update(updatePayload)
        .eq("stripe_subscription_id", sub.id)
        .select("id");

      if (bySubErr) {
        return NextResponse.json(
          { ok: false, error: "Failed to update subscriber by subscription." },
          { status: 500 }
        );
      }

      let matchedRows = bySub?.length ?? 0;

      if (matchedRows === 0 && customerId) {
        const { data: byCust, error: byCustErr } = await sb
          .from("subscribers")
          .update(updatePayload)
          .eq("stripe_customer_id", customerId)
          .select("id");

        if (byCustErr) {
          return NextResponse.json(
            { ok: false, error: "Failed to update subscriber by customer." },
            { status: 500 }
          );
        }
        matchedRows = byCust?.length ?? 0;
      }

      if (matchedRows === 0 && customerId) {
        const email = await fetchCustomerEmail(stripe, customerId);
        if (email) {
          const { error: upsertErr } = await sb.from("subscribers").upsert(
            {
              email,
              ...updatePayload,
            },
            { onConflict: "email" }
          );
          if (upsertErr) {
            return NextResponse.json(
              { ok: false, error: "Failed to upsert subscriber state." },
              { status: 500 }
            );
          }
        }
      }
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId =
        typeof sub.customer === "string" ? sub.customer : sub.customer.id;

      if (!isBcResearchSubscription(sub)) {
        const { data: existing, error: existingErr } = await sb
          .from("subscribers")
          .select("id")
          .eq("stripe_subscription_id", sub.id)
          .maybeSingle();

        if (existingErr) {
          return NextResponse.json(
            { ok: false, error: "Failed to check existing subscriber." },
            { status: 500 }
          );
        }
        if (!existing) {
          return NextResponse.json({
            ok: true,
            ignored: true,
            reason: "non_bc_research_event",
          });
        }
      }

      const cancelPayload = {
        tier: "FREE" as SubscriberTier,
        status: "canceled",
        stripe_subscription_id: sub.id,
        stripe_customer_id: customerId,
      };

      const { data: bySub, error: bySubErr } = await sb
        .from("subscribers")
        .update(cancelPayload)
        .eq("stripe_subscription_id", sub.id)
        .select("id");

      if (bySubErr) {
        return NextResponse.json(
          { ok: false, error: "Failed to cancel subscriber by subscription." },
          { status: 500 }
        );
      }

      let matchedRows = bySub?.length ?? 0;

      if (matchedRows === 0 && customerId) {
        const { data: byCust, error: byCustErr } = await sb
          .from("subscribers")
          .update(cancelPayload)
          .eq("stripe_customer_id", customerId)
          .select("id");

        if (byCustErr) {
          return NextResponse.json(
            { ok: false, error: "Failed to cancel subscriber by customer." },
            { status: 500 }
          );
        }
        matchedRows = byCust?.length ?? 0;
      }

      if (matchedRows === 0 && customerId) {
        const email = await fetchCustomerEmail(stripe, customerId);
        if (email) {
          const { error: upsertErr } = await sb.from("subscribers").upsert(
            {
              email,
              ...cancelPayload,
            },
            { onConflict: "email" }
          );
          if (upsertErr) {
            return NextResponse.json(
              { ok: false, error: "Failed to upsert canceled subscriber." },
              { status: 500 }
            );
          }
        }
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ ok: true, received: event.type });
}
