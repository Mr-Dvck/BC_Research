import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import type { SubscriberTier } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_RE = /^[a-z0-9-]+$/;
const PRO_WATCHLIST_LIMIT = 25;

const subscriberLocks = new Map<number, Promise<void>>();

async function withSubscriberLock<T>(
  subscriberId: number,
  fn: () => Promise<T>
): Promise<T> {
  const prev = subscriberLocks.get(subscriberId) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => next);
  subscriberLocks.set(subscriberId, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (subscriberLocks.get(subscriberId) === chained) {
      subscriberLocks.delete(subscriberId);
    }
  }
}

export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Database service credentials are not configured." },
      { status: 503 }
    );
  }

  let body: {
    email?: unknown;
    company_slug?: unknown;
    alert_threshold_pct?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json(
      { ok: false, error: "Please provide a valid subscriber email." },
      { status: 400 }
    );
  }

  const companySlug =
    typeof body.company_slug === "string"
      ? body.company_slug.trim().toLowerCase()
      : "";
  if (
    !companySlug ||
    companySlug.length > 120 ||
    !SLUG_RE.test(companySlug)
  ) {
    return NextResponse.json(
      { ok: false, error: "Please provide a valid company_slug." },
      { status: 400 }
    );
  }

  let alertThresholdPct = -15;
  if (
    body.alert_threshold_pct !== undefined &&
    body.alert_threshold_pct !== null
  ) {
    if (
      typeof body.alert_threshold_pct !== "number" ||
      !Number.isInteger(body.alert_threshold_pct) ||
      body.alert_threshold_pct < -100 ||
      body.alert_threshold_pct > 0
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "alert_threshold_pct must be an integer between -100 and 0.",
        },
        { status: 400 }
      );
    }
    alertThresholdPct = body.alert_threshold_pct;
  }

  const sb = getServiceSupabase();

  const { data: subscriber, error: subErr } = await sb
    .from("subscribers")
    .select("id, tier, status")
    .eq("email", email)
    .maybeSingle();

  if (subErr) {
    return NextResponse.json(
      { ok: false, error: "Failed to verify subscriber status." },
      { status: 500 }
    );
  }

  const tier = (subscriber?.tier as SubscriberTier | undefined) ?? "FREE";
  const isEligible =
    Boolean(subscriber) &&
    subscriber?.status === "active" &&
    (tier === "PRO" || tier === "TEAM");

  if (!isEligible || !subscriber) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Active PRO or TEAM subscription required to manage watchlists.",
      },
      { status: 403 }
    );
  }

  const { data: company, error: compErr } = await sb
    .from("companies")
    .select("id, slug, name")
    .eq("slug", companySlug)
    .eq("is_active", true)
    .maybeSingle();

  if (compErr) {
    return NextResponse.json(
      { ok: false, error: "Failed to look up company." },
      { status: 500 }
    );
  }

  if (!company) {
    return NextResponse.json(
      { ok: false, error: `Tracked company "${companySlug}" not found.` },
      { status: 404 }
    );
  }

  return withSubscriberLock(subscriber.id as number, async () => {
    const { data: existingWatch, error: watchLookupErr } = await sb
      .from("watchlists")
      .select("id")
      .eq("subscriber_id", subscriber.id)
      .eq("company_id", company.id)
      .maybeSingle();

    if (watchLookupErr) {
      return NextResponse.json(
        { ok: false, error: "Failed to inspect existing watchlist." },
        { status: 500 }
      );
    }

    if (!existingWatch && tier === "PRO") {
      const { count, error: countErr } = await sb
        .from("watchlists")
        .select("id", { count: "exact", head: true })
        .eq("subscriber_id", subscriber.id);

      if (countErr) {
        return NextResponse.json(
          { ok: false, error: "Failed to verify watchlist quota." },
          { status: 500 }
        );
      }

      if ((count ?? 0) >= PRO_WATCHLIST_LIMIT) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "PRO plan limit of 25 watched companies reached. Upgrade to TEAM for unlimited watchlists.",
          },
          { status: 409 }
        );
      }
    }

    const { data: watchlist, error: upsertErr } = await sb
      .from("watchlists")
      .upsert(
        {
          subscriber_id: subscriber.id,
          company_id: company.id,
          alert_threshold_pct: alertThresholdPct,
        },
        { onConflict: "subscriber_id,company_id" }
      )
      .select("id, subscriber_id, company_id, alert_threshold_pct, created_at")
      .single();

    if (upsertErr || !watchlist) {
      return NextResponse.json(
        { ok: false, error: "Failed to save watchlist entry." },
        { status: 500 }
      );
    }

    if (!existingWatch && tier === "PRO") {
      const { count: afterCount, error: afterCountErr } = await sb
        .from("watchlists")
        .select("id", { count: "exact", head: true })
        .eq("subscriber_id", subscriber.id);

      if (!afterCountErr && (afterCount ?? 0) > PRO_WATCHLIST_LIMIT) {
        await sb.from("watchlists").delete().eq("id", watchlist.id);
        return NextResponse.json(
          {
            ok: false,
            error:
              "PRO plan limit of 25 watched companies reached. Upgrade to TEAM for unlimited watchlists.",
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json({
      ok: true,
      tier,
      company: {
        id: company.id,
        slug: company.slug,
        name: company.name,
      },
      watchlist,
    });
  });
}
