#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "===================================================="
echo "  Yıldız Akışı — BOY Oyunlaştırılmış Alıştırma Sistemi"
echo "===================================================="

if [ ! -f "$ROOT_DIR/backend/.env" ]; then
  cp "$ROOT_DIR/backend/.env.example" "$ROOT_DIR/backend/.env"
  echo "[Bilgi] backend/.env dosyası .env.example'dan oluşturuldu."
fi

echo "[1/2] Başlangıç veritabanı kontrol ediliyor..."
pnpm --dir "$ROOT_DIR/backend" seed

echo "[2/2] Sunucu ve Web Arayüzü başlatılıyor..."
echo "      Web Adresi: http://localhost:4000"
exec pnpm --dir "$ROOT_DIR/backend" start
