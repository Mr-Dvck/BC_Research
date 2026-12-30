import fs from "node:fs";
import path from "node:path";
import { getPublicSupabase } from "@/lib/supabase";
import type {
  AtsProvider,
  JobSnapshotRow,
  LatestCompanySignal,
  SecFilingRow,
  WarnNoticeRow,
} from "@/lib/types";

interface SeedCompany {
  slug: string;
  name: string;
  ticker: string | null;
  cik: string | null;
  ats_provider: AtsProvider;
  ats_slug: string;
  sector: string;
  hq_state: string | null;
  website_url: string | null;
}

let cachedSeed: SeedCompany[] | null = null;

export function getSeedCompanies(): SeedCompany[] {
  if (cachedSeed) return cachedSeed;
  const seedPath = path.join(process.cwd(), "pipeline", "seed_companies.json");
  if (!fs.existsSync(seedPath)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as SeedCompany[];
  cachedSeed = parsed;
  return parsed;
}

function seedToLatestSignal(seed: SeedCompany, idx: number): LatestCompanySignal {
  return {
    id: idx + 1,
    company_id: idx + 1,
    slug: seed.slug,
    name: seed.name,
    ticker: seed.ticker,
    cik: seed.cik,
    ats_provider: seed.ats_provider,
    ats_slug: seed.ats_slug,
    sector: seed.sector,
    hq_state: seed.hq_state,
    website_url: seed.website_url,
    score_date: null,
    risk_score: null,
    status: null,
    delta_7d_pct: null,
    delta_30d_pct: null,
    signals_json: null,
    snapshot_date: null,
    total_open_roles: null,
    dept_breakdown: null,
    location_breakdown: null,
  };
}

export async function getAllLatestSignals(): Promise<LatestCompanySignal[]> {
  const sb = getPublicSupabase();
  if (sb) {
    const { data, error } = await sb
      .from("latest_company_signals")
      .select("*")
      .order("name", { ascending: true })
      .limit(1000);
    if (!error && data && data.length > 0) {
      return data as LatestCompanySignal[];
    }
  }
  return getSeedCompanies().map(seedToLatestSignal);
}

export async function getSignalMovers(): Promise<{
  steepestDrops: LatestCompanySignal[];
  fastestExpanding: LatestCompanySignal[];
  trackedCount: number;
  scoredCount: number;
}> {
  const all = await getAllLatestSignals();
  const scored = all.filter((c) => c.risk_score !== null);

  const steepestDrops = [...scored]
    .sort((a, b) => {
      const scoreDiff = (b.risk_score ?? 0) - (a.risk_score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (a.delta_30d_pct ?? 0) - (b.delta_30d_pct ?? 0);
    })
    .slice(0, 10);

  const expandingCandidates = scored.filter(
    (c) => c.status !== "HIGH_RISK" && c.status !== "FREEZE_WATCH"
  );
  const positiveOrExpanding = expandingCandidates.filter(
    (c) =>
      c.status === "EXPANDING" ||
      (c.delta_30d_pct !== null && c.delta_30d_pct > 0) ||
      (c.delta_7d_pct !== null && c.delta_7d_pct > 0)
  );
  const expandingPool =
    positiveOrExpanding.length > 0 ? positiveOrExpanding : expandingCandidates;

  const fastestExpanding = [...expandingPool]
    .sort((a, b) => {
      const aExp = a.status === "EXPANDING" ? 1 : 0;
      const bExp = b.status === "EXPANDING" ? 1 : 0;
      if (bExp !== aExp) return bExp - aExp;
      const aDelta = a.delta_30d_pct ?? a.delta_7d_pct ?? -999;
      const bDelta = b.delta_30d_pct ?? b.delta_7d_pct ?? -999;
      if (bDelta !== aDelta) return bDelta - aDelta;
      return (b.total_open_roles ?? 0) - (a.total_open_roles ?? 0);
    })
    .slice(0, 10);

  return {
    steepestDrops: steepestDrops.length > 0 ? steepestDrops : all.slice(0, 10),
    fastestExpanding:
      scored.length > 0 ? fastestExpanding : all.slice(10, 20),
    trackedCount: all.length,
    scoredCount: scored.length,
  };
}

export async function getCompanyDetail(slug: string): Promise<{
  company: LatestCompanySignal | null;
  snapshots: JobSnapshotRow[];
  filings: SecFilingRow[];
  warnNotices: WarnNoticeRow[];
}> {
  const sb = getPublicSupabase();
  if (sb) {
    const { data: comp } = await sb
      .from("latest_company_signals")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (comp) {
      const companyId = (comp as LatestCompanySignal).company_id;
      const [snapRes, secRes, warnRes] = await Promise.all([
        sb
          .from("job_snapshots")
          .select("*")
          .eq("company_id", companyId)
          .order("snapshot_date", { ascending: true })
          .limit(90),
        sb
          .from("sec_filings")
          .select("*")
          .eq("company_id", companyId)
          .order("filing_date", { ascending: false })
          .limit(20),
        sb
          .from("warn_notices")
          .select("*")
          .eq("company_id", companyId)
          .order("notice_date", { ascending: false })
          .limit(20),
      ]);

      return {
        company: comp as LatestCompanySignal,
        snapshots: (snapRes.data ?? []) as JobSnapshotRow[],
        filings: (secRes.data ?? []) as SecFilingRow[],
        warnNotices: (warnRes.data ?? []) as WarnNoticeRow[],
      };
    }
  }

  const seed = getSeedCompanies();
  const idx = seed.findIndex((c) => c.slug === slug);
  if (idx === -1) {
    return { company: null, snapshots: [], filings: [], warnNotices: [] };
  }

  return {
    company: seedToLatestSignal(seed[idx], idx),
    snapshots: [],
    filings: [],
    warnNotices: [],
  };
}
