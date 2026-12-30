import nodemailer from "nodemailer";
import { Resend } from "resend";
import { buildUnsubscribeUrls } from "@/lib/unsubscribe";

export interface EmailSendResult {
  sent: boolean;
  provider: "resend" | "smtp" | "none";
  error?: string;
}

export interface TransactionalEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  includeUnsubscribe?: boolean;
}

function appendUnsubscribeFooter(
  html: string,
  text: string | undefined,
  pageUrl: string
): { html: string; text?: string } {
  const footerHtml = `
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 12px 0;" />
    <p style="font-size:12px;color:#6b7280;margin:0;">
      Don't want these emails?
      <a href="${pageUrl}" style="color:#b45309;">Unsubscribe in one click</a>.
    </p>
  `;
  const nextHtml = `${html}${footerHtml}`;
  const nextText = text
    ? `${text}\n\nUnsubscribe in one click: ${pageUrl}`
    : undefined;
  return { html: nextHtml, text: nextText };
}

export async function sendTransactionalEmail({
  to,
  subject,
  html,
  text,
  includeUnsubscribe = true,
}: TransactionalEmailInput): Promise<EmailSendResult> {
  const recipient = to.trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    return { sent: false, provider: "none", error: "Invalid recipient email." };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.SMTP_FROM_EMAIL?.trim() ||
    "BC Research <alerts@bcresearch.net>";

  let finalHtml = html;
  let finalText = text;
  const headers: Record<string, string> = {};

  if (
    includeUnsubscribe &&
    (process.env.UNSUBSCRIBE_SECRET?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
  ) {
    try {
      const { apiUrl, pageUrl } = buildUnsubscribeUrls(recipient);
      headers["List-Unsubscribe"] = `<${apiUrl}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
      const withFooter = appendUnsubscribeFooter(html, text, pageUrl);
      finalHtml = withFooter.html;
      finalText = withFooter.text;
    } catch {
      // Skip unsubscribe decoration only if signing fails
    }
  }

  // 1. Prefer Resend if configured
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resend = new Resend(resendKey);
      const { error } = await resend.emails.send({
        from: fromEmail,
        to: recipient,
        subject,
        html: finalHtml,
        text: finalText,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      });
      if (!error) {
        return { sent: true, provider: "resend" };
      }
      return {
        sent: false,
        provider: "resend",
        error: "Resend rejected email dispatch.",
      };
    } catch {
      return {
        sent: false,
        provider: "resend",
        error: "Resend dispatch network error.",
      };
    }
  }

  // 2. Fallback to SMTP (nodemailer) if configured
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT?.trim() || "587");
    const secure = port === 465;
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      await transporter.sendMail({
        from: fromEmail,
        to: recipient,
        subject,
        html: finalHtml,
        text: finalText,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      });
      return { sent: true, provider: "smtp" };
    } catch {
      return {
        sent: false,
        provider: "smtp",
        error: "SMTP dispatch error.",
      };
    }
  }

  // 3. No provider configured yet — clean no-op
  return { sent: false, provider: "none" };
}
