#Requires -Version 7.0
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"

& pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root "scripts/fetch-v3-hand.ps1")
& pwsh -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root "scripts/install-v3-skills-and-ui.ps1")

if (Get-Command blender -ErrorAction SilentlyContinue) {
    Write-Host "=== Running Blender 5.1 V3 Real Hand & Living Props Builder ===" -ForegroundColor Cyan
    & blender --background --factory-startup --python-exit-code 1 `
        --python (Join-Path $Root "blender/upgrade_v3_world.py") `
        -- --cc0 (Join-Path $Root "assets/cc0") --out (Join-Path $AppDir "public/assets/models")
} else {
    Write-Warning "Blender not found in PATH. Run blender/upgrade_v3_world.py manually."
}

Write-Host "=== V3 Upgrade Ready! Launch Antigravity with: pwsh -File scripts/launch-agy-v3.ps1 ===" -ForegroundColor Green
