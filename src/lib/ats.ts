import type { AtsProvider, DeptBreakdown } from "@/lib/types";

const SLUG_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;

const ALLOWLISTED_HOSTS: Record<string, AtsProvider> = {
  "boards.greenhouse.io": "greenhouse",
  "boards-api.greenhouse.io": "greenhouse",
  "job-boards.greenhouse.io": "greenhouse",
  "jobs.lever.co": "lever",
  "api.lever.co": "lever",
  "jobs.ashbyhq.com": "ashby",
  "api.ashbyhq.com": "ashby",
};

const ATS_USER_AGENT = "BCResearchIntel/1.0 (contact@bcresearch.net)";
const ATS_TIMEOUT_MS = 10_000;

export class AtsUpstreamError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "AtsUpstreamError";
    this.status = status;
  }
}

export interface ParsedAtsInput {
  provider?: AtsProvider;
  slug: string;
}

export interface LiveAtsBoardData {
  provider: AtsProvider;
  slug: string;
  companyName: string;
  total_open_roles: number;
  dept_breakdown: DeptBreakdown;
  top_locations: Array<{ location: string; count: number }>;
}

/**
 * Deterministic department classifier matching the Python pipeline's
 * normalize_department() contract. Zero PII — returns canonical aggregate bucket.
 */
export function normalizeDepartment(
  rawDept?: string | null,
  title?: string | null
): keyof DeptBreakdown {
  const combined = `${rawDept ?? ""} ${title ?? ""}`.toLowerCase();

  if (
    /\b(eng|engineer|engineering|software|backend|frontend|fullstack|full-stack|infra|infrastructure|platform|devops|sre|security|secops|data|ml|ai|machine learning|research scientist|mobile|ios|android|cloud|architect|qa|quality)\b/.test(
      combined
    )
  ) {
    return "engineering";
  }

  if (
    /\b(sales|gtm|go-to-market|marketing|growth|revenue|account executive|ae|sdr|bdr|business development|partnerships|customer success|solutions|field|demand gen|brand|communications)\b/.test(
      combined
    )
  ) {
    return "sales_gtm";
  }

  if (
    /\b(product|pm|design|ux|ui|creative|user research|product management)\b/.test(
      combined
    )
  ) {
    return "product";
  }

  if (
    /\b(ops|operations|people|hr|human resources|talent|recruiting|recruiter|finance|accounting|legal|compliance|counsel|admin|workplace|it|support|facilities|procurement|strategy)\b/.test(
      combined
    )
  ) {
    return "ops";
  }

  return "other";
}

function extractSlugFromUrl(url: URL, provider: AtsProvider): string | null {
  const host = url.hostname.toLowerCase();
  const segments = url.pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  let candidate: string | null = null;

  if (provider === "greenhouse") {
    if (host === "boards-api.greenhouse.io") {
      // /v1/boards/{slug}/jobs
      const boardsIdx = segments.indexOf("boards");
      if (boardsIdx !== -1 && segments[boardsIdx + 1]) {
        candidate = segments[boardsIdx + 1];
      }
    } else {
      // boards.greenhouse.io/{slug} or boards.greenhouse.io/embed/job_board?for={slug}
      const forParam = url.searchParams.get("for");
      if (forParam) {
        candidate = forParam.trim();
      } else if (segments[0] && segments[0] !== "embed") {
        candidate = segments[0];
      }
    }
  } else if (provider === "lever") {
    if (host === "api.lever.co") {
      // /v0/postings/{slug}
      const postingsIdx = segments.indexOf("postings");
      if (postingsIdx !== -1 && segments[postingsIdx + 1]) {
        candidate = segments[postingsIdx + 1];
      }
    } else if (segments[0]) {
      candidate = segments[0];
    }
  } else if (provider === "ashby") {
    if (host === "api.ashbyhq.com") {
      // /posting-api/job-board/{slug}
      const boardIdx = segments.indexOf("job-board");
      if (boardIdx !== -1 && segments[boardIdx + 1]) {
        candidate = segments[boardIdx + 1];
      }
    } else if (segments[0]) {
      candidate = segments[0];
    }
  }

  if (!candidate || !SLUG_REGEX.test(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * Parses a Greenhouse / Lever / Ashby career board URL or bare slug.
 * Enforces strict hostname allowlist and slug regex to prevent SSRF.
 */
export function parseAtsInput(input: string): ParsedAtsInput | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 300) return null;

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  const firstToken = trimmed.split("/")[0]?.toLowerCase() ?? "";
  const isSchemelessAllowlisted = firstToken in ALLOWLISTED_HOSTS;

  if (hasScheme || isSchemelessAllowlisted) {
    let parsed: URL;
    try {
      parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    } catch {
      return null;
    }

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    const provider = ALLOWLISTED_HOSTS[host];
    if (!provider) {
      return null;
    }

    const slug = extractSlugFromUrl(parsed, provider);
    if (!slug) {
      return null;
    }

    return { provider, slug };
  }

  // Reject arbitrary URL-like or path-like inputs not matching allowlisted hosts
  if (/[/:?#\\\s]/.test(trimmed)) {
    return null;
  }

  if (!SLUG_REGEX.test(trimmed)) {
    return null;
  }

  return { slug: trimmed };
}

function emptyDeptBreakdown(): DeptBreakdown {
  return {
    engineering: 0,
    sales_gtm: 0,
    product: 0,
    ops: 0,
    other: 0,
  };
}

function rankTopLocations(
  counts: Map<string, number>,
  limit = 8
): Array<{ location: string; count: number }> {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([location, count]) => ({ location, count }));
}

function formatSlugAsName(slug: string): string {
  return slug
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function fetchGreenhouseBoard(
  slug: string
): Promise<LiveAtsBoardData | null> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(
    slug
  )}/jobs?content=false`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": ATS_USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(ATS_TIMEOUT_MS),
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new AtsUpstreamError(`Greenhouse returned HTTP ${res.status}`, 502);
  }

  const data = (await res.json()) as {
    jobs?: Array<{
      title?: string;
      departments?: Array<{ name?: string }>;
      location?: { name?: string };
    }>;
  };

  if (!Array.isArray(data.jobs)) return null;

  const dept = emptyDeptBreakdown();
  const locations = new Map<string, number>();

  for (const job of data.jobs) {
    const rawDept = job.departments?.[0]?.name ?? null;
    const bucket = normalizeDepartment(rawDept, job.title ?? null);
    dept[bucket] += 1;

    const loc = job.location?.name?.trim() || "Unspecified";
    locations.set(loc, (locations.get(loc) ?? 0) + 1);
  }

  return {
    provider: "greenhouse",
    slug,
    companyName: formatSlugAsName(slug),
    total_open_roles: data.jobs.length,
    dept_breakdown: dept,
    top_locations: rankTopLocations(locations),
  };
}

async function fetchLeverBoard(
  slug: string
): Promise<LiveAtsBoardData | null> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(
    slug
  )}?mode=json`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": ATS_USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(ATS_TIMEOUT_MS),
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new AtsUpstreamError(`Lever returned HTTP ${res.status}`, 502);
  }

  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return null;

  const dept = emptyDeptBreakdown();
  const locations = new Map<string, number>();

  for (const item of data as Array<{
    text?: string;
    categories?: {
      department?: string;
      team?: string;
      location?: string;
    };
  }>) {
    const rawDept =
      item.categories?.department ?? item.categories?.team ?? null;
    const bucket = normalizeDepartment(rawDept, item.text ?? null);
    dept[bucket] += 1;

    const loc = item.categories?.location?.trim() || "Unspecified";
    locations.set(loc, (locations.get(loc) ?? 0) + 1);
  }

  return {
    provider: "lever",
    slug,
    companyName: formatSlugAsName(slug),
    total_open_roles: data.length,
    dept_breakdown: dept,
    top_locations: rankTopLocations(locations),
  };
}

async function fetchAshbyBoard(
  slug: string
): Promise<LiveAtsBoardData | null> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(
    slug
  )}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": ATS_USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(ATS_TIMEOUT_MS),
    cache: "no-store",
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new AtsUpstreamError(`Ashby returned HTTP ${res.status}`, 502);
  }

  const data = (await res.json()) as {
    jobs?: Array<{
      title?: string;
      department?: string;
      team?: string;
      location?: string;
      isListed?: boolean;
    }>;
  };

  if (!Array.isArray(data.jobs)) return null;

  const listedJobs = data.jobs.filter((j) => j.isListed !== false);
  const dept = emptyDeptBreakdown();
  const locations = new Map<string, number>();

  for (const job of listedJobs) {
    const rawDept = job.department ?? job.team ?? null;
    const bucket = normalizeDepartment(rawDept, job.title ?? null);
    dept[bucket] += 1;

    const loc = job.location?.trim() || "Unspecified";
    locations.set(loc, (locations.get(loc) ?? 0) + 1);
  }

  return {
    provider: "ashby",
    slug,
    companyName: formatSlugAsName(slug),
    total_open_roles: listedJobs.length,
    dept_breakdown: dept,
    top_locations: rankTopLocations(locations),
  };
}

/**
 * Fetches live public ATS job counts without storing or returning PII.
 * When `provider` is omitted, deterministically probes:
 *   greenhouse -> lever -> ashby
 */
export async function fetchLiveAtsBoard({
  provider,
  slug,
}: {
  provider?: AtsProvider;
  slug: string;
}): Promise<LiveAtsBoardData | null> {
  if (!SLUG_REGEX.test(slug)) {
    return null;
  }

  const providers: AtsProvider[] = provider
    ? [provider]
    : ["greenhouse", "lever", "ashby"];

  let lastUpstreamError: AtsUpstreamError | null = null;

  for (const p of providers) {
    try {
      const board =
        p === "greenhouse"
          ? await fetchGreenhouseBoard(slug)
          : p === "lever"
            ? await fetchLeverBoard(slug)
            : await fetchAshbyBoard(slug);

      if (board) {
        return board;
      }
    } catch (err) {
      if (err instanceof AtsUpstreamError) {
        lastUpstreamError = err;
      } else {
        lastUpstreamError = new AtsUpstreamError(
          `Upstream ${p} lookup failed`,
          502
        );
      }
      if (provider) {
        throw lastUpstreamError;
      }
    }
  }

  if (lastUpstreamError && provider) {
    throw lastUpstreamError;
  }

  return null;
}
