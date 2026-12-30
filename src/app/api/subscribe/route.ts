import { NextResponse } from "next/server";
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

    return NextResponse.json({
      ok: true,
      persisted,
      emailSent: false,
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
