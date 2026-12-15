#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"
$Port = 4173

Write-Host "=== SIGNAL // ZERO — Pass-2 Full Verification (Build + Impeccable Slop Gate + Playwright) ===" -ForegroundColor Green

Write-Host "[1/3] Running Impeccable 63-rule deterministic slop detector..." -ForegroundColor Cyan
npx -y impeccable detect (Join-Path $AppDir "src")

Write-Host "[2/3] Running TypeScript & Vite production build..." -ForegroundColor Cyan
Push-Location $AppDir
try {
    npm run build
} finally {
    Pop-Location
}

Write-Host "[3/3] Running Playwright 6-stage desktop + mobile visual & perf audit..." -ForegroundColor Cyan
$ViteBin = Join-Path $AppDir "node_modules/vite/bin/vite.js"
$ServerProc = Start-Process -FilePath "node" -ArgumentList @($ViteBin, "preview", "--host", "127.0.0.1", "--port", "$Port", "--strictPort") -WorkingDirectory $AppDir -PassThru -NoNewWindow
Start-Sleep -Seconds 2

$ExitCode = 0
try {
    node (Join-Path $Root "scripts/verify-build.mjs") "http://127.0.0.1:$Port" (Join-Path $AppDir "qa-artifacts")
    $ExitCode = $LASTEXITCODE
    if ($ExitCode -eq 0) {
        Write-Host "[3b] Running live Impeccable DOM/contrast audit against http://127.0.0.1:$Port..." -ForegroundColor Cyan
        npx -y impeccable detect "http://127.0.0.1:$Port"
        if ($LASTEXITCODE -ne 0) { $ExitCode = $LASTEXITCODE }
    }
} finally {
    if ($ServerProc -and -not $ServerProc.HasExited) {
        Stop-Process -Id $ServerProc.Id -Force -ErrorAction SilentlyContinue
    }
}

if ($ExitCode -ne 0) {
    throw "Pass-2 QA Gate FAILED (exit code $ExitCode). Inspect app/qa-artifacts/report.json and screenshots."
}
Write-Host "=== PASS-2 QA GATE GREEN! ===" -ForegroundColor Green
