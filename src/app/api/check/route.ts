import { NextResponse } from "next/server";
import {
  AtsUpstreamError,
  fetchLiveAtsBoard,
  parseAtsInput,
} from "@/lib/ats";
import { getAllLatestSignals } from "@/lib/data";
import type { LiveCheckResult } from "@/lib/types";

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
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

export async function GET(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Please wait a minute." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawQuery = (searchParams.get("q") || searchParams.get("url") || "").trim();

  if (!rawQuery) {
    return NextResponse.json(
      { ok: false, error: "Missing query parameter 'q' (company slug or ATS URL)." },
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

  try {
    const trackedList = await getAllLatestSignals();
    const matched = trackedList.find(
      (c) =>
        c.slug === parsed.slug.toLowerCase() ||
        c.ats_slug.toLowerCase() === parsed.slug.toLowerCase()
    );

    const liveBoard = await fetchLiveAtsBoard({
      provider: parsed.provider ?? matched?.ats_provider,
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
