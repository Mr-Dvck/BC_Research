import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getServiceSupabase } from "@/lib/supabase";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_TIERS = new Set(["750_single_dossier", "2500_sector_brief"]);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: unknown;
      email?: unknown;
      organization?: unknown;
      target_company?: unknown;
      budget_tier?: unknown;
      details?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const organization =
      typeof body.organization === "string" ? body.organization.trim() : null;
    const target_company =
      typeof body.target_company === "string"
        ? body.target_company.trim()
        : "";
    const budget_tier =
      typeof body.budget_tier === "string" ? body.budget_tier.trim() : "";
    const details = typeof body.details === "string" ? body.details.trim() : "";

    if (!name || !EMAIL_RE.test(email) || !target_company || !details) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please provide your name, a valid email, target company/sector, and inquiry details.",
        },
        { status: 400 }
      );
    }

    if (!VALID_TIERS.has(budget_tier)) {
      return NextResponse.json(
        { ok: false, error: "Invalid diligence package selected." },
        { status: 400 }
      );
    }

    let persisted = false;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const sb = getServiceSupabase();
      const { error } = await sb.from("brief_inquiries").insert({
        name,
        email,
        organization,
        target_company,
        budget_tier,
        details,
      });
      if (error) {
        return NextResponse.json(
          { ok: false, error: "Could not record inquiry." },
          { status: 500 }
        );
      }
      persisted = true;
    }

    let notified = false;
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const adminEmail =
      process.env.ADMIN_INQUIRY_EMAIL?.trim() || "bcprojects82@gmail.com";
    if (resendKey) {
      const resend = new Resend(resendKey);
      const fromEmail =
        process.env.RESEND_FROM_EMAIL?.trim() ||
        "BC Research <alerts@bcresearch.net>";
      const tierLabel =
        budget_tier === "2500_sector_brief"
          ? "$2,500 Sector & Competitor Intelligence Brief"
          : "$750 Single-Company Deep Dossier";
      const { error: sendErr } = await resend.emails.send({
        from: fromEmail,
        to: adminEmail,
        replyTo: email,
        subject: `[BC Brief Inquiry] ${target_company} — ${tierLabel}`,
        html: `
          <h2>New Custom Diligence Brief Inquiry</h2>
          <p><strong>Name:</strong> ${name}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Organization:</strong> ${organization || "N/A"}</p>
          <p><strong>Target:</strong> ${target_company}</p>
          <p><strong>Package:</strong> ${tierLabel}</p>
          <p><strong>Details:</strong></p>
          <pre style="white-space: pre-wrap; font-family: inherit;">${details}</pre>
        `,
      });
      if (!sendErr) {
        notified = true;
      }
    }

    return NextResponse.json({
      ok: true,
      persisted,
      notified,
      message:
        "Brief inquiry received. We will respond within 1 business day with scope & Stripe invoice.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
