---
slug: quiet-hiring-freezes-ats-sec-join
title: "Why Joining Public ATS Boards + SEC 8-K Filings Spots Layoffs 60 Days Early"
subtitle: "A methodology breakdown of how BC Research correlates Greenhouse, Lever, and Ashby req velocity with SEC Item 2.05 and WARN Act notices."
publishedAt: "2026-12-30"
readingTime: "5 min read"
category: "Methodology & Field Study"
summary: "Most layoff trackers only report restructurings after the press release hits TechCrunch. By joining daily public ATS job-board deltas with SEC EDGAR Form 8-K Item 2.05 and State WARN filings, structural hiring freezes become visible weeks earlier."
keyFindings:
  - "Single-source job scraping is noisy; joining ATS velocity with SEC 8-K Item 2.05 eliminates false positives."
  - "Department-level freezes (Engineering or Sales/GTM dropping >40% in 30 days) precede broad RIFs by 4–8 weeks."
  - "Zero login walls and zero personal data: every signal is derived strictly from public corporate & government endpoints."
  - "400+ tech, SaaS, AI, fintech, and public companies are tracked daily at 06:00 ET."
---

## The Blind Spot in Standard Market Intelligence

By the time a layoff hits the news, everyone already knows. Recruiters have already lost candidates, B2B sales reps have wasted a quarter chasing a frozen budget, and equity markets have already repriced the headline.

Yet corporate hiring freezes almost never happen overnight. They leave a clean, public, machine-readable footprint across **three completely separate public databases** that almost nobody joins together:

1. **Public Applicant Tracking System (ATS) Feeds:** Greenhouse, Lever, and Ashby expose public JSON endpoints for company career pages. Tracking daily aggregate counts—and specifically separating **Engineering**, **Product**, and **Sales/GTM**—reveals quiet req pulls weeks before any internal all-hands.
2. **SEC EDGAR Form 8-K Filings:** Public issuers must disclose material restructuring charges under **Item 2.05** (*Costs Associated with Exit or Disposal Activities*) and C-suite exits under **Item 5.02**.
3. **State WARN Act Databases:** Under federal and state WARN laws, qualifying reductions in force generate public notices in state labor portals before separation dates arrive.

## How the BC Signal Score (0–100) Works

Rather than reselling raw job listings or raw government files, BC Research computes a deterministic daily composite score:

- **Job Velocity (0–45 pts):** Measures the steepest 14-day or 30-day percentage contraction in total open roles.
- **Department Freeze (0–20 pts):** Triggers when a core function (Engineering, Product, or Sales/GTM with at least 5 baseline roles) drops by 25%–40%+ within 30 days.
- **SEC 8-K Restructuring Trigger (0–20 pts):** Flags Form `8-K` / `8-K/A` filings containing Item `2.05` (+20), Item `5.02` (+10), or Item `1.02` (+5) within a 60-day lookback window.
- **State WARN Act Trigger (0–15 pts):** Flags matched state WARN notices filed within 90 days.

Companies scoring **60+** enter `HIGH_RISK`, **30–59** enter `FREEZE_WATCH`, while companies expanding open headcount by **+10% over 30 days** (or **+5% over 7 days**) with low risk are tagged `EXPANDING`.

## Try It Free on Any Company

Head back to the [Live Radar](/) to inspect any of our 400+ tracked companies—or paste any unlisted Greenhouse, Lever, or Ashby careers URL into the lookup bar for an instant live department snapshot.
