#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

if [ ! -f "$ROOT_DIR/backend/.env" ]; then
  cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
fi

# Port 4000 boşsa backend sunucusunu arka planda otomatik başlat
BACKEND_PID=""
if ! (echo >/dev/tcp/127.0.0.1/4000) 2>/dev/null; then
  echo "[Kozmik Akış] Arka plan sunucusu başlatılıyor (http://localhost:4000)..."
  (
    cd "$ROOT_DIR/backend"
    pnpm seed >/dev/null 2>&1 || true
    exec node dist/index.js
  ) >/tmp/kozmik_akis_backend.log 2>&1 &
  BACKEND_PID=$!

  for _ in $(seq 1 25); do
    if (echo >/dev/tcp/127.0.0.1/4000) 2>/dev/null; then
      break
    fi
    sleep 0.2
  done
fi

cleanup() {
  if [ -n "$BACKEND_PID" ]; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "[Kozmik Akış] Linux Masaüstü uygulaması açılıyor..."
"$SCRIPT_DIR/kozmik-akis-linux"
