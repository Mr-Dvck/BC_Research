-- 002_sec_ai_summary.sql
-- Stores verified plain-English xAI summaries alongside deterministic SEC item labels.

alter table public.sec_filings
  add column if not exists ai_summary text;
