#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"
if (-not (Test-Path $AppDir)) {
    throw "app/ directory not found. Run this inside your rudraksh-portfolio-new repo root."
}

Write-Host "=== Installing pmndrs/postprocessing for Selective HDR Bloom ===" -ForegroundColor Green
Push-Location $AppDir
try {
    npm install postprocessing --no-audit --no-fund
} finally {
    Pop-Location
}

& pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root "scripts/fetch-cc0-assets.ps1")
& pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root "scripts/install-pass2-skills.ps1")

Write-Host "=== Running Blender 5.1 Pass-2 Hero GLB Upgrade ===" -ForegroundColor Cyan
if (Get-Command blender -ErrorAction SilentlyContinue) {
    & blender --background --factory-startup --python-exit-code 1 `
        --python (Join-Path $Root "blender/upgrade_v2_assets.py") `
        -- --cc0 (Join-Path $Root "assets/cc0") --out (Join-Path $AppDir "public/assets/models")
} else {
    Write-Warning "Blender not in PATH; run blender/upgrade_v2_assets.py manually or let blender-asset-smith execute it."
}

Write-Host "=== Pass-2 Dependencies & Assets Ready! Next: pwsh -File scripts/launch-agy-v2.ps1 ===" -ForegroundColor Green
