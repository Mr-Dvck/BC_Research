#!/usr/bin/env bash
set -euo pipefail

BASE_DIR="$HOME/bc_research_intel"
LOG_DIR="$BASE_DIR/logs"
LOG_FILE="$LOG_DIR/daily.log"

mkdir -p "$LOG_DIR"

{
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] Starting BC Research daily collection..."
  cd "$BASE_DIR"

  if [ -f "$BASE_DIR/.env.local" ]; then
    set -a
    # shellcheck disable=SC1091
    source "$BASE_DIR/.env.local"
    set +a
  else
    echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] ERROR: Missing $BASE_DIR/.env.local" >&2
    exit 1
  fi

  if [ ! -f "$BASE_DIR/.venv/bin/activate" ]; then
    echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] ERROR: Missing Python venv at $BASE_DIR/.venv" >&2
    exit 1
  fi

  # shellcheck disable=SC1091
  source "$BASE_DIR/.venv/bin/activate"
  python "$BASE_DIR/pipeline/run_daily.py" "$@"
  echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] Daily collection finished cleanly."
} >> "$LOG_FILE" 2>&1
