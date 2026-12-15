#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"
if (-not (Test-Path $AppDir)) {
    throw "app/ directory not found. Run scripts/setup-win11.ps1 first."
}

Write-Host "=== Installing Verified UI Registry Components (Zero Prompts) ===" -ForegroundColor Green

Push-Location $AppDir
try {
    # 1. Core shadcn/ui primitives
    Write-Host "[1/4] Adding shadcn/ui primitives..." -ForegroundColor Cyan
    npx -y shadcn@latest add button badge sheet tooltip separator --yes --overwrite

    # 2. React Bits (single-quoted @namespace/slug for PS 7.7.0 safety)
    Write-Host "[2/4] Adding @react-bits components..." -ForegroundColor Cyan
    npx -y shadcn@latest add `
        '@react-bits/GlassSurface-TS-TW' `
        '@react-bits/ShinyText-TS-TW' `
        '@react-bits/BlurText-TS-TW' `
        '@react-bits/DecryptedText-TS-TW' `
        '@react-bits/SpotlightCard-TS-TW' `
        '@react-bits/Magnet-TS-TW' `
        --yes --overwrite

    # 3. Aceternity UI
    Write-Host "[3/4] Adding @aceternity components..." -ForegroundColor Cyan
    npx -y shadcn@latest add `
        '@aceternity/floating-dock' `
        '@aceternity/glowing-effect' `
        --yes --overwrite

    # 4. Magic UI
    Write-Host "[4/4] Adding @magicui components..." -ForegroundColor Cyan
    npx -y shadcn@latest add `
        '@magicui/number-ticker' `
        '@magicui/border-beam' `
        '@magicui/shimmer-button' `
        '@magicui/blur-fade' `
        --yes --overwrite
} finally {
    Pop-Location
}

Write-Host "=== All verified UI components installed cleanly! ===" -ForegroundColor Green
