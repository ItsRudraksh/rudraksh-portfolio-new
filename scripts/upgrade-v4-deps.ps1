$ErrorActionPreference = 'Stop'
Write-Host "=== SIGNAL // ZERO V4 — Installing Howler + Troika Dependencies ===" -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "..\app")
try {
  npm install howler troika-three-text --no-audit --no-fund
  npm install -D @types/howler @types/troika-three-text --no-audit --no-fund
} finally {
  Pop-Location
}
Write-Host "[OK] V4 npm dependencies installed." -ForegroundColor Green
