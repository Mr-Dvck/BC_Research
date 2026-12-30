import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const BASE_URL = (
  process.env.TEST_BASE_URL || "http://127.0.0.1:3011"
).replace(/\/$/, "");

async function getText(routePath) {
  const res = await fetch(`${BASE_URL}${routePath}`);
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

async function postJson(routePath, body, extraHeaders = {}) {
  const res = await fetch(`${BASE_URL}${routePath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json };
}

function walkFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// 1. SSR Pages & SEO Endpoints
// ---------------------------------------------------------------------------

test("GET / returns 200 with BC Signal radar content", async () => {
  const { status, text } = await getText("/");
  assert.equal(status, 200);
  assert.match(text, /BC Signal Score/i);
  assert.match(text, /Spot Hiring Freezes/i);
});

test("GET /company/stripe returns 200 with Stripe profile", async () => {
  const { status, text } = await getText("/company/stripe");
  assert.equal(status, 200);
  assert.match(text, /Stripe/i);
  assert.match(text, /BC Signal Score/i);
});

test("GET /reports and report detail return 200", async () => {
  const listRes = await getText("/reports");
  assert.equal(listRes.status, 200);
  assert.match(listRes.text, /Cross-Source Data Breakdowns/i);

  const detailRes = await getText(
    "/reports/quiet-hiring-freezes-ats-sec-join"
  );
  assert.equal(detailRes.status, 200);
  assert.match(detailRes.text, /8-K/i);
});

test("GET /pricing and GET /briefs return 200", async () => {
  const pricingRes = await getText("/pricing");
  assert.equal(pricingRes.status, 200);
  assert.match(pricingRes.text, /Pro/i);
  assert.match(pricingRes.text, /\$49/);

  const briefsRes = await getText("/briefs");
  assert.equal(briefsRes.status, 200);
  assert.match(briefsRes.text, /Custom Diligence Briefs/i);
  assert.match(briefsRes.text, /\$750/);
});

test("GET /sitemap.xml and GET /robots.txt return valid SEO outputs", async () => {
  const sitemap = await getText("/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.text, /<urlset[\s>]/i);
  assert.match(sitemap.text, /\/company\//);
  assert.match(sitemap.text, /\/reports\//);

  const robots = await getText("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.text, /User-Agent:\s*\*/i);
  assert.match(robots.text, /Disallow:\s*\/api\//i);
  assert.match(robots.text, /Sitemap:.*\/sitemap\.xml/i);
});

// ---------------------------------------------------------------------------
// 2. API Routes: /api/check (live/handled + SSRF protection)
// ---------------------------------------------------------------------------

test("GET & POST /api/check handle Stripe ATS board cleanly", async () => {
  const getRes = await getText(
    "/api/check?q=boards.greenhouse.io%2Fstripe"
  );
  assert.ok(
    getRes.status === 200 || getRes.status === 502,
    `Unexpected status from GET /api/check: ${getRes.status}`
  );
  const getJson = JSON.parse(getRes.text);
  if (getRes.status === 200) {
    assert.equal(getJson.ok, true);
    assert.equal(getJson.company?.ats_provider, "greenhouse");
    assert.equal(typeof getJson.total_open_roles, "number");
  } else {
    assert.equal(getJson.ok, false);
    assert.equal(typeof getJson.error, "string");
  }

  const postRes = await postJson("/api/check", {
    provider: "greenhouse",
    slug: "stripe",
  });
  assert.ok(
    postRes.status === 200 || postRes.status === 502,
    `Unexpected status from POST /api/check: ${postRes.status}`
  );
  assert.ok(postRes.json && typeof postRes.json.ok === "boolean");
});

test("GET /api/check rejects SSRF / non-allowlisted URLs with HTTP 400", async () => {
  const ssrfRes = await getText(
    "/api/check?q=https%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data"
  );
  assert.equal(ssrfRes.status, 400);
  const json = JSON.parse(ssrfRes.text);
  assert.equal(json.ok, false);

  const overlong = await getText(`/api/check?q=${"a".repeat(305)}`);
  assert.equal(overlong.status, 400);
});

// ---------------------------------------------------------------------------
// 3. API Validation & Gating
// ---------------------------------------------------------------------------

test("POST /api/subscribe rejects invalid email with HTTP 400", async () => {
  const res = await postJson("/api/subscribe", { email: "invalid-email" });
  assert.equal(res.status, 400);
  assert.equal(res.json?.ok, false);
});

test("POST /api/inquiries rejects missing fields and bad tier with HTTP 400", async () => {
  const missing = await postJson("/api/inquiries", {
    name: "Test User",
    email: "test@example.com",
  });
  assert.equal(missing.status, 400);
  assert.equal(missing.json?.ok, false);

  const badTier = await postJson("/api/inquiries", {
    name: "Test User",
    email: "test@example.com",
    target_company: "Stripe",
    budget_tier: "999_invalid_tier",
    details: "Check hiring velocity.",
  });
  assert.equal(badTier.status, 400);
  assert.equal(badTier.json?.ok, false);
});

test("POST /api/watchlists validates payload and enforces PRO/TEAM tier gate (403)", async () => {
  const badSlug = await postJson("/api/watchlists", {
    email: "unsubscribed-gate1@example.com",
    company_slug: "BAD SLUG!",
  });
  assert.equal(badSlug.status, 400);

  const unsubscribed = await postJson("/api/watchlists", {
    email: "definitely-not-subscribed-gate1@example.com",
    company_slug: "stripe",
  });
  assert.equal(unsubscribed.status, 403);
  assert.equal(unsubscribed.json?.ok, false);
});

test("POST /api/stripe/checkout rejects invalid tier with HTTP 400", async () => {
  const res = await postJson("/api/stripe/checkout", {
    plan: "FREE",
    email: "test@example.com",
  });
  assert.equal(res.status, 400);
  assert.equal(res.json?.ok, false);
});

test("POST /api/stripe/webhook rejects missing or invalid stripe-signature with HTTP 400", async () => {
  const missingSig = await postJson("/api/stripe/webhook", {
    id: "evt_test_missing",
    type: "checkout.session.completed",
  });
  assert.equal(missingSig.status, 400);
  assert.equal(missingSig.json?.ok, false);

  const invalidSig = await postJson(
    "/api/stripe/webhook",
    { id: "evt_test_invalid", type: "checkout.session.completed" },
    { "stripe-signature": "t=1700000000,v1=deadbeef" }
  );
  assert.equal(invalidSig.status, 400);
  assert.equal(invalidSig.json?.ok, false);
});

// ---------------------------------------------------------------------------
// 4. Static Legacy & Domain Cleanliness Scan
// ---------------------------------------------------------------------------

test("Static scan: zero legacy studio files and zero legacy Gumroad/Cults3D/Gmail references", () => {
  const forbiddenPaths = [
    "src/components/About.tsx",
    "src/components/BC_Trax.tsx",
    "src/components/ChatInterface.tsx",
    "src/components/ForensicAudits.tsx",
    "src/components/Hero.tsx",
    "src/components/Navbar.tsx",
    "src/components/Products.tsx",
    "src/components/ResearchGrid.tsx",
    "src/app/legal/page.tsx",
  ];

  for (const rel of forbiddenPaths) {
    assert.equal(
      fs.existsSync(path.join(REPO_ROOT, rel)),
      false,
      `Legacy studio file still exists: ${rel}`
    );
  }

  const scanDirs = ["src", "public", "content"];
  const textExt = new Set([
    ".ts",
    ".tsx",
    ".js",
    ".mjs",
    ".jsx",
    ".md",
    ".mdx",
    ".json",
    ".css",
    ".txt",
    ".xml",
    ".svg",
  ]);
  const forbiddenPattern = /gumroad|cults3d|bcprojects82@gmail\.com/i;

  for (const dirName of scanDirs) {
    const files = walkFiles(path.join(REPO_ROOT, dirName));
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (!textExt.has(ext)) continue;
      const content = fs.readFileSync(file, "utf8");
      const match = content.match(forbiddenPattern);
      assert.equal(
        match,
        null,
        `Forbidden legacy reference (${match?.[0]}) found in ${path.relative(REPO_ROOT, file)}`
      );
    }
  }
});
