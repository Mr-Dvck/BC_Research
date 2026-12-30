import { NextResponse } from "next/server";
import { sendTransactionalEmail } from "@/lib/email";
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
          { ok: false, error: "Failed to join the waitlist." },
          { status: 500 }
        );
      }
      persisted = true;
    }

    const emailResult = await sendTransactionalEmail({
      to: email,
      subject: "You're on the BC Research Signal Waitlist",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; max-width: 560px; margin: 0 auto; color: #111;">
          <h2>You're on the BC Research Signal Waitlist</h2>
          <p>We are collecting our initial 30-day baseline across 400+ companies using public ATS job boards (Greenhouse, Lever, Ashby), SEC EDGAR Form 8-K filings, and California &amp; Texas WARN Act notices.</p>
          <p>Paid plans remain paused until the baseline completes. We'll notify you once weekly digests and Pro alerts launch.</p>
          <p><a href="https://bcresearch.net">Inspect the live radar &rarr;</a></p>
        </div>
      `,
      text: "You're on the BC Research Signal Waitlist. We'll notify you once our 30-day baseline and email alerts launch. View the radar: https://bcresearch.net",
      includeUnsubscribe: true,
    });

    return NextResponse.json({
      ok: true,
      persisted,
      emailSent: emailResult.sent,
      emailProvider: emailResult.provider,
      message:
        "You're on the waitlist. We'll notify you once our 30-day baseline and email alerts launch.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
