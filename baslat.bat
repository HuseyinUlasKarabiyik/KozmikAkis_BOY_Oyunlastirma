@echo off
chcp 65001 >nul
echo ====================================================
echo   Yildiz Akisi - BOY Oyunlastirilmis Alistirma Sistemi
echo ====================================================

if not exist "backend\.env" (
  copy "backend\.env.example" "backend\.env" >nul
  echo [Bilgi] backend\.env dosyasi .env.example dosyasindan olusturuldu.
)

echo [1/1] Sunucu ve Web Arayuzu baslatiliyor...
echo       Web Adresi: http://localhost:4000
call pnpm --dir backend start
pause
