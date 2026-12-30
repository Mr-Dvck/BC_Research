import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const BASE_URL = (
  process.env.TEST_BASE_URL || "http://127.0.0.1:3011"
).replace(/\/$/, "");

function getServiceSupabaseFromEnv() {
  const envMap = { ...process.env };
  const envPath = path.join(REPO_ROOT, ".env.local");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !envMap[m[1]]) {
        let val = m[2].trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        envMap[m[1]] = val;
      }
    }
  }
  const url = envMap.SUPABASE_URL || envMap.NEXT_PUBLIC_SUPABASE_URL;
  const key = envMap.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let ipSeq = 100;
function nextTestIp() {
  ipSeq += 1;
  return `198.51.100.${(ipSeq % 200) + 10}`;
}

async function getJson(routePath, headers = {}) {
  const res = await fetch(`${BASE_URL}${routePath}`, {
    headers: { "x-forwarded-for": nextTestIp(), ...headers },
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

async function postJson(routePath, body, headers = {}) {
  const res = await fetch(`${BASE_URL}${routePath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": nextTestIp(),
      ...headers,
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

test("SSRF & input fuzzing: /api/check rejects private IPs, bad schemes, spoofs, and oversized inputs with 400", async () => {
  const badInputs = [
    "http://127.0.0.1",
    "http://[::1]",
    "https://169.254.169.254/latest/meta-data",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "boards.greenhouse.io.evil.com/stripe",
    "https://boards.greenhouse.io.evil.com/stripe",
    "https://boards.greenhouse.io@evil.com/stripe",
    "../etc/passwd",
    "https://boards.greenhouse.io/..",
    "https://boards-api.greenhouse.io/v1/boards/..",
    "a".repeat(301),
  ];

  for (const input of badInputs) {
    const res = await getJson(`/api/check?q=${encodeURIComponent(input)}`);
    assert.equal(
      res.status,
      400,
      `Expected HTTP 400 for input ${input}, got ${res.status}`
    );
    assert.equal(res.json?.ok, false);
  }
});

test("Path traversal dot-segments (.. and .) are rejected with HTTP 400 by /api/check", async () => {
  const dotDotGet = await getJson("/api/check?q=..");
  assert.equal(dotDotGet.status, 400);

  const dotGet = await getJson("/api/check?q=.");
  assert.equal(dotGet.status, 400);

  const embedDotDot = await getJson(
    `/api/check?q=${encodeURIComponent("https://boards.greenhouse.io/embed/job_board?for=..")}`
  );
  assert.equal(embedDotDot.status, 400);

  const dotDotPost = await postJson("/api/check", {
    provider: "greenhouse",
    slug: "..",
  });
  assert.equal(dotDotPost.status, 400);
});

test("POST /api/check rejects provider mismatch and non-object JSON with 400", async () => {
  const conflict = await postJson("/api/check", {
    provider: "lever",
    input: "https://boards.greenhouse.io/stripe",
  });
  assert.equal(conflict.status, 400);

  const nullBody = await postJson("/api/check", "null");
  assert.equal(nullBody.status, 400);

  const arrBody = await postJson("/api/check", "[1,2]");
  assert.equal(arrBody.status, 400);
});

test("POST /api/inquiries enforces field max lengths with HTTP 400", async () => {
  const longName = await postJson("/api/inquiries", {
    name: "A".repeat(121),
    email: "test@example.com",
    target_company: "Stripe",
    budget_tier: "750_single_dossier",
    details: "Check velocity.",
  });
  assert.equal(longName.status, 400);

  const longDetails = await postJson("/api/inquiries", {
    name: "Alice",
    email: "test@example.com",
    target_company: "Stripe",
    budget_tier: "750_single_dossier",
    details: "D".repeat(4001),
  });
  assert.equal(longDetails.status, 400);
});

test("POST /api/stripe/checkout rejects null/array JSON body with HTTP 400", async () => {
  const nullRes = await postJson("/api/stripe/checkout", "null");
  assert.equal(nullRes.status, 400);

  const arrRes = await postJson("/api/stripe/checkout", "[1,2]");
  assert.equal(arrRes.status, 400);
});

test("Rate limiting returns 429 + Retry-After on /api/check, /api/subscribe, and /api/inquiries", async () => {
  const checkIp = "203.0.113.210";
  let check429 = null;
  for (let i = 0; i < 21; i++) {
    const res = await getJson("/api/check?q=", { "x-forwarded-for": checkIp });
    if (res.status === 429) check429 = res;
  }
  assert.ok(check429, "Expected /api/check to return 429 after 20 requests");
  assert.ok(Number(check429.headers.get("retry-after")) >= 1);

  const subIp = "203.0.113.211";
  let sub429 = null;
  for (let i = 0; i < 11; i++) {
    const res = await postJson(
      "/api/subscribe",
      { email: "bad-email" },
      { "x-forwarded-for": subIp }
    );
    if (res.status === 429) sub429 = res;
  }
  assert.ok(sub429, "Expected /api/subscribe to return 429 after 10 requests");
  assert.ok(Number(sub429.headers.get("retry-after")) >= 1);

  const inqIp = "203.0.113.212";
  let inq429 = null;
  for (let i = 0; i < 11; i++) {
    const res = await postJson(
      "/api/inquiries",
      { name: "" },
      { "x-forwarded-for": inqIp }
    );
    if (res.status === 429) inq429 = res;
  }
  assert.ok(inq429, "Expected /api/inquiries to return 429 after 10 requests");
  assert.ok(Number(inq429.headers.get("retry-after")) >= 1);
});

test("POST /api/subscribe reactivates canceled FREE subscriber and preserves active PRO tier", async (t) => {
  const sb = getServiceSupabaseFromEnv();
  if (!sb) {
    t.skip("SUPABASE_SERVICE_ROLE_KEY not configured");
    return;
  }

  const ts = Date.now();
  const canceledEmail = `challenger-canceled-${ts}@example.com`;
  const proEmail = `challenger-pro-${ts}@example.com`;

  try {
    await sb.from("subscribers").insert([
      { email: canceledEmail, tier: "FREE", status: "canceled" },
      { email: proEmail, tier: "PRO", status: "active" },
    ]);

    const cancRes = await postJson("/api/subscribe", { email: canceledEmail });
    assert.equal(cancRes.status, 200);
    assert.equal(cancRes.json?.ok, true);
    assert.equal(cancRes.json?.tier, "FREE");

    const { data: cancRow } = await sb
      .from("subscribers")
      .select("tier, status")
      .eq("email", canceledEmail)
      .single();
    assert.equal(cancRow?.tier, "FREE");
    assert.equal(cancRow?.status, "active");

    const proRes = await postJson("/api/subscribe", { email: proEmail });
    assert.equal(proRes.status, 200);
    assert.equal(proRes.json?.tier, "PRO");

    const { data: proRow } = await sb
      .from("subscribers")
      .select("tier, status")
      .eq("email", proEmail)
      .single();
    assert.equal(proRow?.tier, "PRO");
    assert.equal(proRow?.status, "active");
  } finally {
    await sb
      .from("subscribers")
      .delete()
      .in("email", [canceledEmail, proEmail]);
  }
});

test("Concurrent POST /api/watchlists requests for PRO never exceed 25-company cap", async (t) => {
  const sb = getServiceSupabaseFromEnv();
  if (!sb) {
    t.skip("SUPABASE_SERVICE_ROLE_KEY not configured");
    return;
  }

  const raceEmail = `challenger-race-${Date.now()}@example.com`;
  try {
    const { data: sub, error: subErr } = await sb
      .from("subscribers")
      .insert({ email: raceEmail, tier: "PRO", status: "active" })
      .select("id")
      .single();
    assert.ifError(subErr);

    const { data: comps, error: compErr } = await sb
      .from("companies")
      .select("id, slug")
      .eq("is_active", true)
      .order("id")
      .limit(28);
    assert.ifError(compErr);
    assert.ok((comps?.length ?? 0) >= 28);

    const seedRows = comps.slice(0, 24).map((c) => ({
      subscriber_id: sub.id,
      company_id: c.id,
    }));
    const { error: seedErr } = await sb.from("watchlists").insert(seedRows);
    assert.ifError(seedErr);

    const responses = await Promise.all(
      comps.slice(24, 28).map((c) =>
        postJson("/api/watchlists", {
          email: raceEmail,
          company_slug: c.slug,
        })
      )
    );

    const okCount = responses.filter((r) => r.status === 200).length;
    const conflictCount = responses.filter((r) => r.status === 409).length;
    assert.equal(okCount, 1, `Expected exactly 1 success at 24/25, got ${okCount}`);
    assert.equal(conflictCount, 3, `Expected 3 conflicts (409), got ${conflictCount}`);

    const { count } = await sb
      .from("watchlists")
      .select("id", { count: "exact", head: true })
      .eq("subscriber_id", sub.id);
    assert.equal(count, 25);
  } finally {
    await sb.from("subscribers").delete().eq("email", raceEmail);
  }
});
