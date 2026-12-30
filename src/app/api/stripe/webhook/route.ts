import { NextResponse } from "next/server";
import Stripe from "stripe";
import { getServiceSupabase } from "@/lib/supabase";
import type { SubscriberTier } from "@/lib/types";

function resolveTierFromMetadata(meta?: Stripe.Metadata | null): SubscriberTier {
  const raw = (meta?.tier || "").toUpperCase();
  if (raw === "TEAM") return "TEAM";
  if (raw === "PRO") return "PRO";
  return "PRO";
}

function mapSubscriptionStatus(
  stripeStatus: Stripe.Subscription.Status
): "active" | "past_due" | "canceled" {
  if (stripeStatus === "active" || stripeStatus === "trialing") {
    return "active";
  }
  if (stripeStatus === "past_due" || stripeStatus === "unpaid") {
    return "past_due";
  }
  return "canceled";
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
      const email = (
        session.customer_details?.email ||
        session.customer_email ||
        ""
      )
        .trim()
        .toLowerCase();
      if (!email) break;

      const tier = resolveTierFromMetadata(session.metadata);
      const customerId =
        typeof session.customer === "string"
          ? session.customer
          : session.customer?.id ?? null;
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription?.id ?? null;

      await sb.from("subscribers").upsert(
        {
          email,
          tier,
          stripe_customer_id: customerId,
          stripe_subscription_id: subscriptionId,
          status: "active",
        },
        { onConflict: "email" }
      );
      break;
    }

    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId =
        typeof sub.customer === "string" ? sub.customer : sub.customer.id;
      const mappedStatus = mapSubscriptionStatus(sub.status);
      const tier: SubscriberTier =
        mappedStatus === "canceled"
          ? "FREE"
          : resolveTierFromMetadata(sub.metadata);

      await sb
        .from("subscribers")
        .update({
          tier,
          stripe_subscription_id: sub.id,
          status: mappedStatus,
        })
        .eq("stripe_customer_id", customerId);
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const customerId =
        typeof sub.customer === "string" ? sub.customer : sub.customer.id;

      await sb
        .from("subscribers")
        .update({
          tier: "FREE",
          status: "canceled",
        })
        .eq("stripe_customer_id", customerId);
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ ok: true, received: event.type });
}
