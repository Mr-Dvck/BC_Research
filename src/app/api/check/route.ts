import { NextResponse } from "next/server";
import {
  AtsUpstreamError,
  fetchLiveAtsBoard,
  parseAtsInput,
} from "@/lib/ats";
import { getAllLatestSignals } from "@/lib/data";
import type { AtsProvider, LiveCheckResult } from "@/lib/types";

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const MAX_INPUT_LEN = 300;
const VALID_PROVIDERS = new Set<AtsProvider>(["greenhouse", "lever", "ashby"]);

const ipHits = new Map<string, number[]>();

function getClientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local"
  );
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;

  if (ipHits.size > 500) {
    for (const [key, timestamps] of ipHits.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        ipHits.delete(key);
      } else {
        ipHits.set(key, fresh);
      }
    }
  }

  const recent = (ipHits.get(ip) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX) {
    const oldest = recent[0] ?? now;
    const retryAfter = Math.max(
      1,
      Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000)
    );
    ipHits.set(ip, recent);
    return { allowed: false, retryAfter };
  }

  recent.push(now);
  ipHits.set(ip, recent);
  return { allowed: true, retryAfter: 0 };
}

async function handleCheck(
  rawQuery: string,
  explicitProvider?: AtsProvider
): Promise<NextResponse> {
  if (!rawQuery) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Missing company slug or ATS URL (provide 'q'/'url' or JSON 'input'/'slug').",
      },
      { status: 400 }
    );
  }

  if (rawQuery.length > MAX_INPUT_LEN) {
    return NextResponse.json(
      {
        ok: false,
        error: `Input exceeds maximum length of ${MAX_INPUT_LEN} characters.`,
      },
      { status: 400 }
    );
  }

  const parsed = parseAtsInput(rawQuery);
  if (!parsed) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Enter a company slug (e.g. stripe) or a valid Greenhouse, Lever, or Ashby careers URL.",
      },
      { status: 400 }
    );
  }

  if (
    explicitProvider &&
    parsed.provider &&
    explicitProvider !== parsed.provider
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: `URL host belongs to ${parsed.provider}, which conflicts with provider '${explicitProvider}'.`,
      },
      { status: 400 }
    );
  }

  const resolvedProvider = explicitProvider ?? parsed.provider;

  try {
    const trackedList = await getAllLatestSignals();
    const slugLower = parsed.slug.toLowerCase();
    const matched = trackedList.find((c) => {
      const slugMatches =
        c.slug === slugLower || c.ats_slug.toLowerCase() === slugLower;
      if (!slugMatches) return false;
      return resolvedProvider ? c.ats_provider === resolvedProvider : true;
    });

    const liveBoard = await fetchLiveAtsBoard({
      provider: resolvedProvider ?? matched?.ats_provider,
      slug: matched?.ats_slug ?? parsed.slug,
    });

    if (!liveBoard) {
      return NextResponse.json(
        {
          ok: false,
          error: `No public Greenhouse, Lever, or Ashby board found for "${rawQuery}".`,
        },
        { status: 404 }
      );
    }

    const payload: LiveCheckResult = {
      ok: true,
      source: matched ? "tracked" : "live_ats",
      company: {
        name: matched?.name ?? liveBoard.companyName,
        slug: matched?.slug ?? liveBoard.slug.toLowerCase(),
        ats_provider: liveBoard.provider,
        ats_slug: liveBoard.slug,
        tracked: Boolean(matched),
      },
      total_open_roles: liveBoard.total_open_roles,
      dept_breakdown: liveBoard.dept_breakdown,
      top_locations: liveBoard.top_locations,
      signal_score: matched?.risk_score ?? null,
      status: matched?.status ?? null,
      checked_at: new Date().toISOString(),
    };

    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof AtsUpstreamError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Unexpected error querying public ATS feed." },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  const rate = checkRateLimit(getClientIp(req));
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawQuery = (
    searchParams.get("q") ??
    searchParams.get("url") ??
    ""
  ).trim();

  return handleCheck(rawQuery);
}

export async function POST(req: Request) {
  const rate = checkRateLimit(getClientIp(req));
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } }
    );
  }

  let body: {
    input?: unknown;
    q?: unknown;
    url?: unknown;
    provider?: unknown;
    slug?: unknown;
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

  let explicitProvider: AtsProvider | undefined;
  if (body.provider !== undefined && body.provider !== null && body.provider !== "") {
    if (typeof body.provider !== "string") {
      return NextResponse.json(
        { ok: false, error: "Provider must be greenhouse, lever, or ashby." },
        { status: 400 }
      );
    }
    const p = body.provider.trim().toLowerCase() as AtsProvider;
    if (!VALID_PROVIDERS.has(p)) {
      return NextResponse.json(
        { ok: false, error: "Provider must be greenhouse, lever, or ashby." },
        { status: 400 }
      );
    }
    explicitProvider = p;
  }

  const rawCandidate =
    body.input ?? body.q ?? body.url ?? body.slug ?? "";
  if (typeof rawCandidate !== "string") {
    return NextResponse.json(
      { ok: false, error: "Input or slug must be a string." },
      { status: 400 }
    );
  }

  return handleCheck(rawCandidate.trim(), explicitProvider);
}
