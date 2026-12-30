export type AtsProvider = "greenhouse" | "lever" | "ashby";

export type SignalStatus =
  | "EXPANDING"
  | "STABLE"
  | "FREEZE_WATCH"
  | "HIGH_RISK";

export type SubscriberTier = "FREE" | "PRO" | "TEAM";

export interface DeptBreakdown {
  engineering: number;
  sales_gtm: number;
  product: number;
  ops: number;
  other: number;
}

export type LocationBreakdown = Record<string, number>;

export interface SignalsJson {
  components: {
    job_velocity: number;
    dept_freeze: number;
    sec_filing: number;
    warn_act: number;
  };
  total_open_roles: number;
  prev_7d_roles: number | null;
  prev_14d_roles: number | null;
  prev_30d_roles: number | null;
  bullets: string[];
}

export interface CompanyRow {
  id: number;
  slug: string;
  name: string;
  ticker: string | null;
  cik: string | null;
  ats_provider: AtsProvider;
  ats_slug: string;
  sector: string;
  hq_state: string | null;
  website_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface JobSnapshotRow {
  id: number;
  company_id: number;
  snapshot_date: string;
  total_open_roles: number;
  dept_breakdown: DeptBreakdown;
  location_breakdown: LocationBreakdown;
  created_at: string;
}

export interface SecFilingRow {
  id: number;
  company_id: number;
  accession_no: string;
  form_type: string;
  filing_date: string;
  items: string[];
  summary: string | null;
  ai_summary?: string | null;
  edgar_url: string;
  created_at: string;
}

export interface WarnNoticeRow {
  id: number;
  company_id: number;
  state: string;
  notice_date: string;
  effective_date: string | null;
  employees_affected: number | null;
  city: string | null;
  source_url: string;
  notice_hash: string;
  created_at: string;
}

export interface SignalScoreRow {
  id: number;
  company_id: number;
  score_date: string;
  risk_score: number;
  status: SignalStatus;
  delta_7d_pct: number | null;
  delta_30d_pct: number | null;
  signals_json: SignalsJson;
  created_at: string;
}

export interface LatestCompanySignal {
  id?: number;
  company_id?: number;
  slug: string;
  name: string;
  ticker: string | null;
  cik: string | null;
  ats_provider: AtsProvider;
  ats_slug: string;
  sector: string;
  hq_state: string | null;
  website_url: string | null;
  score_date: string | null;
  risk_score: number | null;
  status: SignalStatus | null;
  delta_7d_pct: number | null;
  delta_30d_pct: number | null;
  signals_json: SignalsJson | null;
  snapshot_date: string | null;
  total_open_roles: number | null;
  dept_breakdown: DeptBreakdown | null;
  location_breakdown: LocationBreakdown | null;
}

export interface LiveCheckResult {
  ok: boolean;
  source: "tracked" | "live_ats";
  company: {
    name: string;
    slug: string;
    ats_provider: AtsProvider;
    ats_slug: string;
    tracked: boolean;
  };
  total_open_roles: number;
  dept_breakdown: DeptBreakdown;
  top_locations: Array<{ location: string; count: number }>;
  signal_score?: number | null;
  status?: SignalStatus | null;
  checked_at: string;
}

export interface ReportArticle {
  slug: string;
  title: string;
  subtitle: string;
  publishedAt: string;
  readingTime: string;
  category: string;
  summary: string;
  keyFindings: string[];
  content: string;
}
