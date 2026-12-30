import fs from "node:fs";
import path from "node:path";
import type { ReportArticle } from "@/lib/types";

const REPORTS_DIR = path.join(process.cwd(), "content", "reports");

function parseFrontmatter(raw: string): {
  meta: Record<string, string | string[]>;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw };
  }

  const [, header, body] = match;
  const meta: Record<string, string | string[]> = {};
  let currentListKey: string | null = null;

  for (const line of header.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("- ") && currentListKey) {
      const existing = meta[currentListKey];
      const item = trimmed.slice(2).replace(/^["']|["']$/g, "");
      if (Array.isArray(existing)) {
        existing.push(item);
      } else {
        meta[currentListKey] = [item];
      }
      continue;
    }

    const kvMatch = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!kvMatch) continue;

    const key = kvMatch[1];
    const value = kvMatch[2].trim();

    if (!value) {
      currentListKey = key;
      meta[key] = [];
    } else {
      currentListKey = null;
      meta[key] = value.replace(/^["']|["']$/g, "");
    }
  }

  return { meta, body: body.trim() };
}

function fileToReport(filename: string): ReportArticle {
  const fullPath = path.join(REPORTS_DIR, filename);
  const raw = fs.readFileSync(fullPath, "utf8");
  const { meta, body } = parseFrontmatter(raw);
  const defaultSlug = filename
    .replace(/\.md$/, "")
    .replace(/^\d+-/, "");

  const str = (key: string, fallback = ""): string => {
    const val = meta[key];
    return typeof val === "string" ? val : fallback;
  };

  const arr = (key: string): string[] => {
    const val = meta[key];
    return Array.isArray(val) ? val : [];
  };

  return {
    slug: str("slug", defaultSlug),
    title: str("title", defaultSlug),
    subtitle: str("subtitle", ""),
    publishedAt: str("publishedAt", "2026-04-01"),
    readingTime: str("readingTime", "6 min read"),
    category: str("category", "Sector Investigation"),
    summary: str("summary", ""),
    keyFindings: arr("keyFindings"),
    content: body,
  };
}

export function getAllReports(): ReportArticle[] {
  if (!fs.existsSync(REPORTS_DIR)) {
    return [];
  }

  const files = fs
    .readdirSync(REPORTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  return files
    .map(fileToReport)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getReportBySlug(slug: string): ReportArticle | null {
  const reports = getAllReports();
  return reports.find((r) => r.slug === slug) ?? null;
}
