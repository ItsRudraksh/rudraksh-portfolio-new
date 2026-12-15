#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"
$Port = 4173

Write-Host "=== SIGNAL // ZERO — Production Build & Playwright QA Gate ===" -ForegroundColor Green

Push-Location $AppDir
try {
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "Production build failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

$ViteBin = Join-Path $AppDir "node_modules/vite/bin/vite.js"
$ServerProc = Start-Process -FilePath "node" -ArgumentList @($ViteBin, "preview", "--host", "127.0.0.1", "--port", "$Port", "--strictPort") -WorkingDirectory $AppDir -PassThru -NoNewWindow
Start-Sleep -Seconds 2

$ExitCode = 0
try {
    node (Join-Path $Root "scripts/verify-build.mjs") "http://127.0.0.1:$Port" (Join-Path $AppDir "qa-artifacts")
    $ExitCode = $LASTEXITCODE
} finally {
    if ($ServerProc -and -not $ServerProc.HasExited) {
        Stop-Process -Id $ServerProc.Id -Force -ErrorAction SilentlyContinue
    }
}

if ($ExitCode -ne 0) {
    throw "QA Gate FAILED with exit code $ExitCode. Inspect app/qa-artifacts/report.json and screenshots."
}
Write-Host "=== ALL QA GATES PASSED! ===" -ForegroundColor Green
