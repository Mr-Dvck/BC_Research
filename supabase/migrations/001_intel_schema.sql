-- 001_intel_schema.sql
-- BC Research Cross-Source Intelligence Engine schema, views, triggers, and RLS.

-- Enums
create type public.ats_provider as enum ('greenhouse', 'lever', 'ashby');
create type public.signal_status as enum ('EXPANDING', 'STABLE', 'FREEZE_WATCH', 'HIGH_RISK');
create type public.subscriber_tier as enum ('FREE', 'PRO', 'TEAM');

-- 1. public.companies
create table public.companies (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  ticker text,
  cik text,
  ats_provider public.ats_provider not null,
  ats_slug text not null,
  sector text not null default 'Software',
  hq_state text,
  website_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ats_provider, ats_slug)
);

create index companies_active_idx
  on public.companies (is_active)
  where is_active = true;

create index companies_cik_idx
  on public.companies (cik)
  where cik is not null;

-- 2. public.job_snapshots
create table public.job_snapshots (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  snapshot_date date not null,
  total_open_roles integer not null check (total_open_roles >= 0),
  dept_breakdown jsonb not null default '{}'::jsonb,
  location_breakdown jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (company_id, snapshot_date)
);

create index job_snapshots_company_date_idx
  on public.job_snapshots (company_id, snapshot_date desc);

create index job_snapshots_date_idx
  on public.job_snapshots (snapshot_date desc);

-- 3. public.sec_filings
create table public.sec_filings (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  accession_no text not null unique,
  form_type text not null,
  filing_date date not null,
  items text[] not null default '{}',
  summary text,
  edgar_url text not null,
  created_at timestamptz not null default now()
);

create index sec_filings_company_date_idx
  on public.sec_filings (company_id, filing_date desc);

create index sec_filings_items_gin_idx
  on public.sec_filings using gin (items);

-- 4. public.warn_notices
create table public.warn_notices (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  state text not null,
  notice_date date not null,
  effective_date date,
  employees_affected integer check (employees_affected is null or employees_affected >= 0),
  city text,
  source_url text not null,
  notice_hash text not null unique,
  created_at timestamptz not null default now()
);

create index warn_notices_company_date_idx
  on public.warn_notices (company_id, notice_date desc);

-- 5. public.signal_scores
create table public.signal_scores (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies(id) on delete cascade,
  score_date date not null,
  risk_score integer not null check (risk_score >= 0 and risk_score <= 100),
  status public.signal_status not null,
  delta_7d_pct numeric(7,2),
  delta_30d_pct numeric(7,2),
  signals_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (company_id, score_date)
);

create index signal_scores_date_score_idx
  on public.signal_scores (score_date desc, risk_score desc);

create index signal_scores_company_date_idx
  on public.signal_scores (company_id, score_date desc);

-- 6. public.subscribers
create table public.subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(btrim(email))),
  tier public.subscriber_tier not null default 'FREE',
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  status text not null default 'active' check (status in ('active', 'past_due', 'canceled', 'unsubscribed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. public.watchlists
create table public.watchlists (
  id bigint generated always as identity primary key,
  subscriber_id bigint not null references public.subscribers(id) on delete cascade,
  company_id bigint not null references public.companies(id) on delete cascade,
  alert_threshold_pct integer not null default -15,
  created_at timestamptz not null default now(),
  unique (subscriber_id, company_id)
);

create index watchlists_subscriber_idx
  on public.watchlists (subscriber_id);

create index watchlists_company_idx
  on public.watchlists (company_id);

-- 8. public.brief_inquiries
create table public.brief_inquiries (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  organization text,
  target_company text not null,
  budget_tier text not null check (budget_tier in ('750_single_dossier', '2500_sector_brief')),
  details text not null,
  created_at timestamptz not null default now()
);

-- Updated-at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger companies_set_updated_at
  before update on public.companies
  for each row
  execute function public.set_updated_at();

create trigger subscribers_set_updated_at
  before update on public.subscribers
  for each row
  execute function public.set_updated_at();

-- Latest company signals view (security_invoker = true)
create or replace view public.latest_company_signals
with (security_invoker = true) as
select
  c.id as company_id,
  c.slug,
  c.name,
  c.ticker,
  c.cik,
  c.ats_provider,
  c.ats_slug,
  c.sector,
  c.hq_state,
  c.website_url,
  c.is_active,
  s.score_date,
  s.risk_score,
  s.status,
  s.delta_7d_pct,
  s.delta_30d_pct,
  s.signals_json,
  j.snapshot_date,
  j.total_open_roles,
  j.dept_breakdown,
  j.location_breakdown
from public.companies c
left join (
  select distinct on (company_id)
    company_id,
    score_date,
    risk_score,
    status,
    delta_7d_pct,
    delta_30d_pct,
    signals_json
  from public.signal_scores
  order by company_id, score_date desc
) s on s.company_id = c.id
left join (
  select distinct on (company_id)
    company_id,
    snapshot_date,
    total_open_roles,
    dept_breakdown,
    location_breakdown
  from public.job_snapshots
  order by company_id, snapshot_date desc
) j on j.company_id = c.id
where c.is_active = true;

-- Row Level Security
alter table public.companies enable row level security;
alter table public.job_snapshots enable row level security;
alter table public.sec_filings enable row level security;
alter table public.warn_notices enable row level security;
alter table public.signal_scores enable row level security;
alter table public.subscribers enable row level security;
alter table public.watchlists enable row level security;
alter table public.brief_inquiries enable row level security;

-- Public Intelligence Tables: read-only access for anon & authenticated
grant select on
  public.companies,
  public.job_snapshots,
  public.sec_filings,
  public.warn_notices,
  public.signal_scores,
  public.latest_company_signals
to anon, authenticated;

create policy "public_select_companies"
  on public.companies
  for select
  to anon, authenticated
  using (true);

create policy "public_select_job_snapshots"
  on public.job_snapshots
  for select
  to anon, authenticated
  using (true);

create policy "public_select_sec_filings"
  on public.sec_filings
  for select
  to anon, authenticated
  using (true);

create policy "public_select_warn_notices"
  on public.warn_notices
  for select
  to anon, authenticated
  using (true);

create policy "public_select_signal_scores"
  on public.signal_scores
  for select
  to anon, authenticated
  using (true);

-- Private Tables: revoke all grants from anon/authenticated; default-deny RLS
revoke all on
  public.subscribers,
  public.watchlists,
  public.brief_inquiries
from anon, authenticated;
