import crypto from "node:crypto";

function getUnsubscribeSecret(): string {
  return (
    process.env.UNSUBSCRIBE_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}

function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://bcresearch.net"
  ).replace(/\/$/, "");
}

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64url");
}

function fromBase64Url(str: string): Buffer {
  return Buffer.from(str, "base64url");
}

export function createUnsubscribeToken(email: string): string {
  const secret = getUnsubscribeSecret();
  if (!secret) {
    throw new Error(
      "Missing UNSUBSCRIBE_SECRET or SUPABASE_SERVICE_ROLE_KEY for unsubscribe token signing."
    );
  }
  const normalized = email.trim().toLowerCase();
  const payloadB64 = toBase64Url(Buffer.from(normalized, "utf8"));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(normalized, "utf8")
    .digest();
  const sigB64 = toBase64Url(sig);
  return `${payloadB64}.${sigB64}`;
}

export function verifyUnsubscribeToken(token: string): string | null {
  const secret = getUnsubscribeSecret();
  if (!secret || typeof token !== "string") {
    return null;
  }
  const parts = token.trim().split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return null;
  }

  try {
    const email = fromBase64Url(payloadB64).toString("utf8").trim().toLowerCase();
    if (!email || !email.includes("@") || email.length > 254) {
      return null;
    }

    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(email, "utf8")
      .digest();
    const providedSig = fromBase64Url(sigB64);

    if (expectedSig.length !== providedSig.length) {
      return null;
    }
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) {
      return null;
    }

    return email;
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrls(email: string): {
  apiUrl: string;
  pageUrl: string;
  token: string;
} {
  const token = createUnsubscribeToken(email);
  const encoded = encodeURIComponent(token);
  const base = getSiteUrl();
  return {
    apiUrl: `${base}/api/unsubscribe?token=${encoded}`,
    pageUrl: `${base}/unsubscribe?token=${encoded}`,
    token,
  };
}

export function buildUnsubscribeUrl(email: string): string {
  return buildUnsubscribeUrls(email).apiUrl;
}
