import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { verifyUnsubscribeToken } from "@/lib/unsubscribe";

async function processUnsubscribe(token: string) {
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Missing unsubscribe token." },
      { status: 400 }
    );
  }

  const email = verifyUnsubscribeToken(token);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Invalid or tampered unsubscribe token." },
      { status: 400 }
    );
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      { ok: false, error: "Database service credentials are not configured." },
      { status: 503 }
    );
  }

  const sb = getServiceSupabase();
  const { error } = await sb
    .from("subscribers")
    .update({ status: "unsubscribed" })
    .eq("email", email);

  if (error) {
    return NextResponse.json(
      { ok: false, error: "Could not update subscription status." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    unsubscribed: true,
    email,
  });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = (searchParams.get("token") || "").trim();
  return processUnsubscribe(token);
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  let token = (searchParams.get("token") || "").trim();

  if (!token) {
    const contentType = req.headers.get("content-type") || "";
    try {
      if (contentType.includes("application/json")) {
        const body = (await req.json()) as { token?: unknown };
        token = typeof body?.token === "string" ? body.token.trim() : "";
      } else if (
        contentType.includes("application/x-www-form-urlencoded") ||
        contentType.includes("multipart/form-data")
      ) {
        const form = await req.formData();
        const val = form.get("token");
        token = typeof val === "string" ? val.trim() : "";
      }
    } catch {
      // Fall through to missing token check
    }
  }

  return processUnsubscribe(token);
}
