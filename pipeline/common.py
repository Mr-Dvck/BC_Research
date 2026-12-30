"""Shared utilities for the BC Research Python ingestion & scoring pipeline."""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
import re
import smtplib
from email.message import EmailMessage
from pathlib import Path
from typing import Literal
from urllib.parse import quote

import requests
from dotenv import load_dotenv
from supabase import Client, create_client

DEFAULT_USER_AGENT = "BCResearchIntel/1.0 (contact@bcresearch.net)"

DeptKey = Literal["engineering", "sales_gtm", "product", "ops", "other"]

_REPO_ROOT = Path(__file__).resolve().parent.parent
_ENV_LOADED = False

logger = logging.getLogger("bc_intel")


def configure_logging(level: int = logging.INFO) -> None:
    """Configure consistent pipeline logging without exposing secrets."""
    if not logging.getLogger().handlers:
        logging.basicConfig(
            level=level,
            format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        )


def load_env() -> None:
    """Load .env.local and .env from repository root once without overriding OS env."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    env_local = _REPO_ROOT / ".env.local"
    env_file = _REPO_ROOT / ".env"
    if env_local.exists():
        load_dotenv(env_local, override=False)
    if env_file.exists():
        load_dotenv(env_file, override=False)
    _ENV_LOADED = True


def get_supabase_client() -> Client:
    """Create a Supabase service-role client from environment variables."""
    load_env()
    url = (os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if not url or not key:
        raise RuntimeError(
            "Missing SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY in environment."
        )
    return create_client(url, key)


def get_sec_user_agent() -> str:
    """Return compliant SEC EDGAR User-Agent string."""
    load_env()
    ua = (os.getenv("SEC_USER_AGENT") or "").strip()
    return ua if ua else DEFAULT_USER_AGENT


_DEPT_PATTERNS: list[tuple[DeptKey, re.Pattern[str]]] = [
    (
        "engineering",
        re.compile(
            r"\b("
            r"eng|engineering|engineer|software|swe|developer|devops|sre|"
            r"infra|infrastructure|platform|security|infosec|cybersecurity|"
            r"data|analytics|ml|ai|machine\s+learning|artificial\s+intelligence|"
            r"qa|quality\s+assurance|test\s+automation|backend|back-end|frontend|front-end|"
            r"fullstack|full-stack|mobile|ios|android|embedded|firmware|hardware|"
            r"systems|architect|cloud|r&d|research\s+scientist|research\s+engineer|"
            r"technology|it|information\s+technology|compute|robotics|silicon|asic"
            r")\b",
            re.IGNORECASE,
        ),
    ),
    (
        "product",
        re.compile(
            r"\b("
            r"product|product\s+management|product\s+manager|pm|design|"
            r"ux|ui|user\s+experience|user\s+research|ux\s+research|creative|"
            r"industrial\s+design"
            r")\b",
            re.IGNORECASE,
        ),
    ),
    (
        "sales_gtm",
        re.compile(
            r"\b("
            r"sales|gtm|go-to-market|go\s+to\s+market|revenue|revops|"
            r"marketing|growth|business\s+development|bdr|sdr|account\s+executive|"
            r"account\s+manager|customer\s+success|partnerships|alliances|channel|"
            r"solutions\s+architect|solutions\s+engineer|sales\s+engineer|"
            r"pre-sales|presales|commercial|field|brand|communications|pr|"
            r"demand\s+gen|demand\s+generation|content|merchandising|enterprise\s+sales|"
            r"client\s+services|adoption"
            r")\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ops",
        re.compile(
            r"\b("
            r"ops|operations|finance|accounting|financial|legal|counsel|compliance|"
            r"hr|human\s+resources|people|talent|recruiting|recruitment|workplace|"
            r"facilities|admin|administrative|executive|strategy|corp\s+dev|"
            r"corporate\s+development|procurement|supply\s+chain|logistics|"
            r"support|customer\s+support|trust\s+&\s+safety|trust\s+and\s+safety|"
            r"payroll|tax|audit|risk|g&a|general\s+and\s+administrative|fp&a|treasury|"
            r"manufacturing|quality\s+control"
            r")\b",
            re.IGNORECASE,
        ),
    ),
]


def normalize_department(raw_dept: str | None, title: str | None = None) -> DeptKey:
    """Deterministically classify a role department/title into one of 5 canonical keys."""
    for candidate in (raw_dept, title):
        if not candidate or not isinstance(candidate, str):
            continue
        cleaned = candidate.strip()
        if not cleaned:
            continue
        for dept_key, pattern in _DEPT_PATTERNS:
            if pattern.search(cleaned):
                return dept_key
    return "other"


_LEGAL_SUFFIX_RE = re.compile(
    r"\b(?:inc|incorporated|corp|corporation|llc|ltd|limited|plc|co)\b"
)
_NON_ALNUM_RE = re.compile(r"[^a-z0-9\s]+")
_MULTI_SPACE_RE = re.compile(r"\s+")


def normalize_company_name(name: str) -> str:
    """Lowercase, strip legal suffixes, and collapse non-alphanumeric whitespace."""
    if not name:
        return ""
    text = name.lower().replace("&", " and ")
    text = _NON_ALNUM_RE.sub(" ", text)
    text = _LEGAL_SUFFIX_RE.sub(" ", text)
    text = _MULTI_SPACE_RE.sub(" ", text).strip()
    return text


def create_unsubscribe_token(email: str) -> str:
    """Create HMAC-SHA256 signed unsubscribe token matching src/lib/unsubscribe.ts."""
    load_env()
    secret = (
        os.getenv("UNSUBSCRIBE_SECRET") or os.getenv("SUPABASE_SERVICE_ROLE_KEY") or ""
    ).strip()
    if not secret:
        raise RuntimeError(
            "Missing UNSUBSCRIBE_SECRET or SUPABASE_SERVICE_ROLE_KEY for unsubscribe signing."
        )
    normalized = (email or "").strip().lower()
    payload_b64 = base64.urlsafe_b64encode(normalized.encode("utf-8")).rstrip(b"=").decode("ascii")
    sig = hmac.new(secret.encode("utf-8"), normalized.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=").decode("ascii")
    return f"{payload_b64}.{sig_b64}"


def build_unsubscribe_urls(email: str) -> tuple[str, str]:
    """Return (api_one_click_url, human_page_url) for a subscriber email."""
    load_env()
    site_url = (os.getenv("NEXT_PUBLIC_SITE_URL") or "https://bcresearch.net").strip().rstrip("/")
    token = create_unsubscribe_token(email)
    encoded = quote(token, safe="")
    return (
        f"{site_url}/api/unsubscribe?token={encoded}",
        f"{site_url}/unsubscribe?token={encoded}",
    )


def _decorate_with_unsubscribe(
    recipient: str,
    html_body: str,
    text_body: str | None,
) -> tuple[str, str | None, dict[str, str]]:
    """Attach RFC 8058 List-Unsubscribe headers and a one-click footer link if secret exists."""
    secret = (
        os.getenv("UNSUBSCRIBE_SECRET") or os.getenv("SUPABASE_SERVICE_ROLE_KEY") or ""
    ).strip()
    if not secret or "@" not in recipient:
        return html_body, text_body, {}
    try:
        api_url, page_url = build_unsubscribe_urls(recipient)
    except Exception:
        return html_body, text_body, {}
    headers = {
        "List-Unsubscribe": f"<{api_url}>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    }
    footer_html = (
        "<hr style='border:none;border-top:1px solid #262936;margin:20px 0 10px 0;' />"
        f"<p style='font-size:11px;color:#9ca3af;margin:0;'>"
        f"<a href='{page_url}' style='color:#fbbf24;'>Unsubscribe in one click</a></p>"
    )
    next_html = f"{html_body}{footer_html}"
    next_text = f"{text_body}\n\nUnsubscribe in one click: {page_url}" if text_body else None
    return next_html, next_text, headers


def _send_via_smtp(
    *,
    from_email: str,
    recipients: list[str],
    subject: str,
    html_body: str,
    text_body: str | None,
    extra_headers: dict[str, str],
) -> bool:
    smtp_host = (os.getenv("SMTP_HOST") or "").strip()
    smtp_user = (os.getenv("SMTP_USER") or "").strip()
    smtp_pass = (os.getenv("SMTP_PASS") or "").strip()
    if not (smtp_host and smtp_user and smtp_pass):
        return False

    port = int((os.getenv("SMTP_PORT") or "587").strip())
    msg = EmailMessage()
    msg["From"] = from_email
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject
    for hk, hv in extra_headers.items():
        msg[hk] = hv

    if text_body:
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
    else:
        msg.set_content("View this email in an HTML-capable client.")
        msg.add_alternative(html_body, subtype="html")

    try:
        if port == 465:
            with smtplib.SMTP_SSL(smtp_host, port, timeout=15) as server:
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, port, timeout=15) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("SMTP email dispatch failed: %s", type(exc).__name__)
        return False


def send_email(
    to: str | list[str],
    subject: str,
    html: str,
    text: str | None = None,
    *,
    include_unsubscribe: bool = True,
) -> bool:
    """Send an email via Resend API with SMTP fallback and automatic unsubscribe headers."""
    load_env()
    recipients = [to] if isinstance(to, str) else list(to)
    recipients = [r.strip().lower() for r in recipients if r and r.strip()]
    if not recipients:
        return False

    from_email = (
        os.getenv("RESEND_FROM_EMAIL")
        or os.getenv("SMTP_FROM_EMAIL")
        or "BC Research <alerts@bcresearch.net>"
    ).strip()

    final_html = html
    final_text = text
    extra_headers: dict[str, str] = {}
    if include_unsubscribe and len(recipients) == 1:
        final_html, final_text, extra_headers = _decorate_with_unsubscribe(
            recipients[0], html, text
        )

    api_key = (os.getenv("RESEND_API_KEY") or "").strip()
    if api_key:
        payload: dict[str, object] = {
            "from": from_email,
            "to": recipients,
            "subject": subject,
            "html": final_html,
        }
        if final_text:
            payload["text"] = final_text
        if extra_headers:
            payload["headers"] = extra_headers

        try:
            resp = requests.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                    "User-Agent": DEFAULT_USER_AGENT,
                },
                json=payload,
                timeout=15,
            )
            if 200 <= resp.status_code < 300:
                return True
            logger.warning("Resend email dispatch failed with HTTP %s", resp.status_code)
            return False
        except requests.RequestException as exc:
            logger.warning("Resend email dispatch network error: %s", type(exc).__name__)
            return False

    if (
        (os.getenv("SMTP_HOST") or "").strip()
        and (os.getenv("SMTP_USER") or "").strip()
        and (os.getenv("SMTP_PASS") or "").strip()
    ):
        return _send_via_smtp(
            from_email=from_email,
            recipients=recipients,
            subject=subject,
            html_body=final_html,
            text_body=final_text,
            extra_headers=extra_headers,
        )

    logger.warning("Neither RESEND_API_KEY nor SMTP credentials configured; skipping email dispatch.")
    return False


def send_resend_email(
    to: str | list[str],
    subject: str,
    html: str,
    text: str | None = None,
) -> bool:
    """Backward-compatible wrapper delegating to send_email() (Resend + SMTP fallback)."""
    return send_email(to=to, subject=subject, html=html, text=text, include_unsubscribe=True)
