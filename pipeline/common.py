"""Shared utilities for the BC Research Python ingestion & scoring pipeline."""

from __future__ import annotations

import logging
import os
import re
from pathlib import Path
from typing import Literal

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


def send_resend_email(
    to: str | list[str],
    subject: str,
    html: str,
    text: str | None = None,
) -> bool:
    """Send an email via Resend REST API. Never logs API keys."""
    load_env()
    api_key = (os.getenv("RESEND_API_KEY") or "").strip()
    if not api_key:
        logger.warning("RESEND_API_KEY not configured; skipping email dispatch.")
        return False

    from_email = (
        os.getenv("RESEND_FROM_EMAIL") or "BC Research <alerts@bcresearch.net>"
    ).strip()

    recipients = [to] if isinstance(to, str) else list(to)
    recipients = [r.strip() for r in recipients if r and r.strip()]
    if not recipients:
        return False

    payload: dict[str, object] = {
        "from": from_email,
        "to": recipients,
        "subject": subject,
        "html": html,
    }
    if text:
        payload["text"] = text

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
