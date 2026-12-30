import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getServiceSupabase } from "@/lib/supabase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: unknown };
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !EMAIL_RE.test(email) || email.length > 254) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    let persisted = false;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const sb = getServiceSupabase();
      const { error } = await sb.from("subscribers").upsert(
        {
          email,
          tier: "FREE",
          status: "active",
        },
        { onConflict: "email", ignoreDuplicates: true }
      );
      if (error) {
        return NextResponse.json(
          { ok: false, error: "Failed to save subscription." },
          { status: 500 }
        );
      }
      persisted = true;
    }

    let emailSent = false;
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      const resend = new Resend(resendKey);
      const fromEmail =
        process.env.RESEND_FROM_EMAIL?.trim() ||
        "BC Research <alerts@bcresearch.net>";
      const { error: sendErr } = await resend.emails.send({
        from: fromEmail,
        to: email,
        subject: "Welcome to BC Research Signal — Monday Hiring-Freeze Digest",
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 560px; margin: 0 auto; color: #111;">
            <h2>You're on the BC Research Signal Digest</h2>
            <p>Every Monday morning you'll receive the 5 sharpest ATS hiring contractions, department freezes, SEC 8-K Item 2.05 filings, and State WARN Act notices across 400+ tracked companies.</p>
            <p><a href="https://bcresearch.net">Inspect the live radar →</a></p>
            <p style="font-size: 12px; color: #666;">Want real-time watchlist alerts? Upgrade to Pro ($49/mo) at <a href="https://bcresearch.net/pricing">bcresearch.net/pricing</a>.</p>
          </div>
        `,
      });
      if (!sendErr) {
        emailSent = true;
      }
    }

    return NextResponse.json({
      ok: true,
      persisted,
      emailSent,
      message: "Subscribed! Your first Monday Hiring-Freeze Digest is queued.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
