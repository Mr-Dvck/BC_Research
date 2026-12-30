"""Minimal xAI chat-completions client for backend SEC 8-K summarization.

Uses plain requests with retry-on-429/5xx and never logs API keys or auth headers.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Any

import requests

from common import load_env

logger = logging.getLogger("bc_intel.llm")

DEFAULT_XAI_MODEL = "grok-4.7"
XAI_CHAT_URL = "https://api.x.ai/v1/chat/completions"
REQUEST_TIMEOUT_S = 30
RETRY_BACKOFFS_S = (1.5, 3.0)


class LlmNotConfiguredError(RuntimeError):
    """Raised when XAI_API_KEY is missing from environment."""


def get_xai_model() -> str:
    """Return configured xAI model ID or the account-verified default."""
    load_env()
    model = (os.getenv("XAI_MODEL") or "").strip()
    return model if model else DEFAULT_XAI_MODEL


def generate_xai_text(
    system_prompt: str,
    user_prompt: str,
    *,
    max_tokens: int = 350,
    temperature: float = 0.1,
    session: requests.Session | None = None,
) -> tuple[str, str]:
    """Call xAI Chat Completions API and return (content, model_used)."""
    load_env()
    api_key = (os.getenv("XAI_API_KEY") or "").strip()
    if not api_key:
        raise LlmNotConfiguredError("XAI_API_KEY is not configured in the environment.")

    model = get_xai_model()
    payload: dict[str, Any] = {
        "model": model,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    http = session if session is not None else requests
    last_error: str | None = None

    for attempt in range(len(RETRY_BACKOFFS_S) + 1):
        try:
            resp = http.post(
                XAI_CHAT_URL,
                headers=headers,
                json=payload,
                timeout=REQUEST_TIMEOUT_S,
            )
            if resp.status_code == 429 or 500 <= resp.status_code < 600:
                last_error = f"HTTP {resp.status_code}"
                if attempt < len(RETRY_BACKOFFS_S):
                    time.sleep(RETRY_BACKOFFS_S[attempt])
                    continue
                raise RuntimeError(f"xAI request failed after retries ({last_error}).")
            if resp.status_code >= 400:
                raise RuntimeError(f"xAI request failed with HTTP {resp.status_code}.")

            data = resp.json()
            choices = data.get("choices") or []
            if not choices:
                raise RuntimeError("xAI response returned empty choices.")
            message = choices[0].get("message") or {}
            content = str(message.get("content") or "").strip()
            if not content:
                raise RuntimeError("xAI response returned empty content.")
            model_used = str(data.get("model") or model).strip()
            return content, model_used
        except requests.RequestException as exc:
            last_error = type(exc).__name__
            if attempt < len(RETRY_BACKOFFS_S):
                time.sleep(RETRY_BACKOFFS_S[attempt])
                continue
            raise RuntimeError(f"xAI network error after retries ({last_error}).") from exc

    raise RuntimeError(f"xAI request failed ({last_error}).")
