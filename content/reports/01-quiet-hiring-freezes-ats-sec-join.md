---
slug: quiet-hiring-freezes-ats-sec-join
title: "How BC Research Joins Public ATS Boards, SEC 8-K Filings, and CA/TX WARN Notices"
subtitle: "A methodology breakdown of how BC Research tracks Greenhouse, Lever, and Ashby job counts alongside SEC Item 2.05 filings and California & Texas WARN notices."
publishedAt: "2026-12-30"
readingTime: "4 min read"
category: "Methodology"
summary: "Instead of reselling raw job listings, BC Research collects daily public ATS headcount snapshots and joins them with SEC EDGAR Form 8-K restructuring disclosures and California EDD & Texas TWC WARN notices."
keyFindings:
  - "Single-source job scraping is noisy; joining ATS velocity with SEC 8-K Item 2.05 adds corporate filing context."
  - "Companies display 'Collecting data' until 30 days of daily ATS snapshots have been recorded."
  - "WARN layoff notice matching currently covers official California EDD and Texas TWC public spreadsheets."
  - "Zero login walls and zero personal data: every signal is derived strictly from public corporate & government endpoints."
---

## Why Cross-Source Tracking Matters

Public corporate hiring changes leave a machine-readable footprint across **three separate public data sources**:

1. **Public Applicant Tracking System (ATS) Feeds:** Greenhouse, Lever, and Ashby expose public JSON endpoints for company career pages. Tracking daily aggregate counts—and separating **Engineering**, **Product**, and **Sales/GTM**—shows how hiring demand shifts over time.
2. **SEC EDGAR Form 8-K Filings:** Public issuers must disclose material restructuring charges under **Item 2.05** (*Costs Associated with Exit or Disposal Activities*) and C-suite exits under **Item 5.02**.
3. **California & Texas WARN Act Databases:** Qualifying layoffs in California and Texas generate public WARN notices published directly by California EDD and Texas TWC. WARN coverage on BC Research currently includes **California & Texas**.

## How the BC Signal Score (0–100) Works

Once a company accumulates **30 days of daily ATS snapshots**, BC Research computes a deterministic daily composite score (until then, the company displays **Collecting data**):

- **Job Velocity (0–45 pts):** Measures the steepest 14-day or 30-day percentage contraction in total open roles.
- **Department Freeze (0–20 pts):** Triggers when a core function (Engineering, Product, or Sales/GTM with at least 5 baseline roles) drops by 25%–40%+ within 30 days.
- **SEC 8-K Restructuring Trigger (0–20 pts):** Flags Form `8-K` / `8-K/A` filings containing Item `2.05` (+20), Item `5.02` (+10), or Item `1.02` (+5) within a 60-day lookback window.
- **California & Texas WARN Act Trigger (0–15 pts):** Flags matched CA EDD or TX TWC WARN notices filed within 90 days.

## Inspect Any Tracked Company

Head back to the [Radar](/) to inspect any of our 400+ tracked companies—or paste any unlisted Greenhouse, Lever, or Ashby careers URL into the lookup bar for a live department count.
