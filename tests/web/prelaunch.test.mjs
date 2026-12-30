import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

const REPO_ROOT = process.cwd();
const PORT = Number(process.env.TEST_PORT || "3098");
const BASE_URL = `http://127.0.0.1:${PORT}`;

function loadEnvLocal() {
  const p = path.join(REPO_ROOT, ".env.local");
  const env = {};
  if (!fs.existsSync(p)) return env;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const idx = t.indexOf("=");
    if (idx === -1) continue;
    const k = t.slice(0, idx).trim();
    let v = t.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    env[k] = v;
  }
  return env;
}

const envLocal = loadEnvLocal();
const SUPABASE_URL = process.env.SUPABASE_URL || envLocal.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || envLocal.SUPABASE_SERVICE_ROLE_KEY;
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || envLocal.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || envLocal.STRIPE_WEBHOOK_SECRET;
const UNSUB_SECRET = process.env.UNSUBSCRIBE_SECRET || envLocal.UNSUBSCRIBE_SECRET || SERVICE_KEY;

function signUnsubToken(email) {
  const norm = email.trim().toLowerCase();
  const payload = Buffer.from(norm, "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", UNSUB_SECRET).update(norm, "utf8").digest("base64url");
  return `${payload}.${sig}`;
}

async function waitForServer(timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/`);
      if (res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Timed out waiting for local Next.js server");
}

async function run() {
  assert.ok(SUPABASE_URL && SERVICE_KEY, "Supabase credentials required for prelaunch test");
  assert.ok(STRIPE_SECRET_KEY && STRIPE_WEBHOOK_SECRET, "Stripe credentials required for webhook test");

  const nextBin = path.join(REPO_ROOT, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...envLocal },
    stdio: "pipe",
  });

  const sb = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const stripe = new Stripe(STRIPE_SECRET_KEY);

  const syntheticSubEmail = `prelaunch-unsub-${Date.now()}@example.com`;
  const foreignEmail = `foreign-stripe-${Date.now()}@example.com`;

  try {
    await waitForServer();

    // 1. Paid sales & briefs stay paused (HTTP 410)
    const chk = await fetch(`${BASE_URL}/api/stripe/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: "PRO" }),
    });
    assert.equal(chk.status, 410, "POST /api/stripe/checkout must stay paused (410)");

    const inq = await fetch(`${BASE_URL}/api/inquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test" }),
    });
    assert.equal(inq.status, 410, "POST /api/inquiries must stay paused (410)");
    console.log("PASS: /api/stripe/checkout and /api/inquiries remain paused (410)");

    // 2. Webhook ignores validly signed NON-BC-Research checkout.session.completed
    const foreignCheckoutPayload = JSON.stringify({
      id: `evt_foreign_chk_${Date.now()}`,
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: `cs_foreign_${Date.now()}`,
          object: "checkout.session",
          mode: "subscription",
          customer: `cus_foreign_${Date.now()}`,
          subscription: null,
          customer_details: { email: foreignEmail },
          metadata: { source: "other-app.example" },
        },
      },
    });
    const foreignCheckoutSig = stripe.webhooks.generateTestHeaderString({
      payload: foreignCheckoutPayload,
      secret: STRIPE_WEBHOOK_SECRET,
    });
    const whChkRes = await fetch(`${BASE_URL}/api/stripe/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": foreignCheckoutSig,
      },
      body: foreignCheckoutPayload,
    });
    assert.equal(whChkRes.status, 200);
    const whChkJson = await whChkRes.json();
    assert.equal(whChkJson.ignored, true, "Foreign checkout webhook must be ignored");

    const { data: foreignRow } = await sb
      .from("subscribers")
      .select("id")
      .eq("email", foreignEmail)
      .maybeSingle();
    assert.equal(foreignRow, null, "Foreign checkout event must NOT write to subscribers");
    console.log("PASS: webhook ignores non-BC-Research checkout.session.completed");

    // 3. Webhook ignores validly signed NON-BC-Research customer.subscription.updated
    const foreignSubPayload = JSON.stringify({
      id: `evt_foreign_sub_${Date.now()}`,
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: `sub_foreign_${Date.now()}`,
          object: "subscription",
          customer: `cus_foreign_sub_${Date.now()}`,
          status: "active",
          metadata: { source: "other-site.example" },
          items: { data: [{ price: { id: "price_unrelated_123", lookup_key: "other_plan" } }] },
        },
      },
    });
    const foreignSubSig = stripe.webhooks.generateTestHeaderString({
      payload: foreignSubPayload,
      secret: STRIPE_WEBHOOK_SECRET,
    });
    const whSubRes = await fetch(`${BASE_URL}/api/stripe/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": foreignSubSig,
      },
      body: foreignSubPayload,
    });
    assert.equal(whSubRes.status, 200);
    const whSubJson = await whSubRes.json();
    assert.equal(whSubJson.ignored, true, "Foreign subscription.updated webhook must be ignored");
    console.log("PASS: webhook ignores non-BC-Research customer.subscription.updated");

    // 4. Unsubscribe rejects tampered token
    const badUnsub = await fetch(`${BASE_URL}/api/unsubscribe?token=tampered.signature`);
    assert.equal(badUnsub.status, 400, "Tampered unsubscribe token must return 400");

    // 5. Unsubscribe accepts valid HMAC token and flips subscriber status = 'unsubscribed'
    const { error: seedErr } = await sb.from("subscribers").upsert(
      { email: syntheticSubEmail, tier: "FREE", status: "active" },
      { onConflict: "email" }
    );
    assert.equal(seedErr, null, "Failed to seed synthetic subscriber");

    const validToken = signUnsubToken(syntheticSubEmail);
    const okUnsub = await fetch(`${BASE_URL}/api/unsubscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: validToken }),
    });
    assert.equal(okUnsub.status, 200);
    const okUnsubJson = await okUnsub.json();
    assert.equal(okUnsubJson.unsubscribed, true);

    const { data: afterRow } = await sb
      .from("subscribers")
      .select("status")
      .eq("email", syntheticSubEmail)
      .single();
    assert.equal(afterRow?.status, "unsubscribed", "Subscriber status must update to unsubscribed");
    console.log("PASS: /api/unsubscribe verifies HMAC and updates DB status");

    // 6. Stripe portal route disabled (HTTP 410) on GET and POST
    const portalGet = await fetch(`${BASE_URL}/api/stripe/portal`);
    assert.equal(portalGet.status, 410, "GET /api/stripe/portal must return 410");
    const portalGetJson = await portalGet.json();
    assert.equal(portalGetJson.disabled, true);

    const portalPost = await fetch(`${BASE_URL}/api/stripe/portal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: syntheticSubEmail }),
    });
    assert.equal(portalPost.status, 410, "POST /api/stripe/portal must return 410");
    const portalPostJson = await portalPost.json();
    assert.equal(portalPostJson.disabled, true);
    console.log("PASS: /api/stripe/portal returns 410 (disabled) on GET and POST");

    // 7. New UI routes render cleanly, /manage has no form/email input, and copy reflects CA & TX WARN
    for (const route of ["/", "/manage", "/unsubscribe", "/pricing"]) {
      const r = await fetch(`${BASE_URL}${route}`);
      assert.equal(r.status, 200, `GET ${route} must return 200`);
    }
    const manageHtml = await (await fetch(`${BASE_URL}/manage`)).text();
    assert.ok(!manageHtml.includes("<form"), "/manage must not render a form");
    assert.ok(!manageHtml.includes('type="email"'), "/manage must not render an email input");
    const homeHtml = await (await fetch(`${BASE_URL}/`)).text();
    assert.ok(homeHtml.includes("California") && homeHtml.includes("Texas"), "Homepage must note CA & TX WARN coverage");
    assert.ok(!homeHtml.includes("New York only"), "Homepage must no longer say New York only");
    assert.ok(!homeHtml.includes("60 Days Before"), "Homepage must not claim 60 Days Before");
    console.log("PASS: /, /manage (no form), /unsubscribe, /pricing render cleanly with honest CA & TX WARN copy");
  } finally {
    await sb.from("subscribers").delete().eq("email", syntheticSubEmail);
    await sb.from("subscribers").delete().eq("email", foreignEmail);
    server.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
