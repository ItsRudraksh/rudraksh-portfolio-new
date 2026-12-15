#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root "app"

Write-Host "=== Installing V3 Anti-AI-Slop Copywriting Skills & Diegetic UI Components ===" -ForegroundColor Green

Push-Location $Root
try {
    Write-Host "[1/4] Installing blader/humanizer..." -ForegroundColor Cyan
    npx -y skills@latest add blader/humanizer --skill humanizer -a antigravity --copy -y

    Write-Host "[2/4] Installing hardikpandya/stop-slop..." -ForegroundColor Cyan
    npx -y skills@latest add hardikpandya/stop-slop --skill stop-slop -a antigravity --copy -y

    Write-Host "[3/4] Installing miqdadbadjuber/anti-slop (antislop-copywriting)..." -ForegroundColor Cyan
    npx -y skills@latest add miqdadbadjuber/anti-slop --skill antislop-copywriting -a antigravity --copy -y

    Write-Host "[4/4] Installing content-designer/ux-writing-skill..." -ForegroundColor Cyan
    npx -y skills@latest add content-designer/ux-writing-skill --skill ux-writing -a antigravity --copy -y
} finally {
    Pop-Location
}

if (Test-Path $AppDir) {
    Push-Location $AppDir
    try {
        Write-Host "Adding diegetic spatial micro-UI components (@cult-ui + motion-primitives)..." -ForegroundColor Cyan
        npx -y shadcn@latest add 'https://motion-primitives.com/c/text-effect.json' --yes --overwrite
        try {
            npx -y shadcn@latest add '@cult-ui/fluted-glass' '@cult-ui/halo-button' --yes --overwrite
        } catch {
            Write-Warning "Optional @cult-ui registry install skipped: $($_.Exception.Message)"
        }
    } finally {
        Pop-Location
    }
}

# Sync upgraded PROJECTS_DATA.json (with real Career Context + Foundry Hall) into app/src/data/projects.json
$DataTarget = Join-Path $AppDir "src/data/projects.json"
New-Item -ItemType Directory -Path (Split-Path -Parent $DataTarget) -Force | Out-Null
Copy-Item -Path (Join-Path $Root "docs/PROJECTS_DATA.json") -Destination $DataTarget -Force

Write-Host "=== V3 Skills, Diegetic UI & Real Career Data Installed! ===" -ForegroundColor Green
