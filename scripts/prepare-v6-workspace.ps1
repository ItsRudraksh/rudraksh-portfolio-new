#Requires -Version 7.0
<#
.SYNOPSIS
  Prepares the local Windows 11 workspace for SIGNAL // ZERO V6 on a clean branch off V5 main.
.DESCRIPTION
  1. Verifies git repo & creates/switches to branch 'v6-living-citadel' from 'main'.
  2. Runs Blender 5.1+ upgrade_v6_citadel.py to generate dark-architectural Citadel,
     submerged colossus hand, and inverted VinylDeck underworld GLBs.
  3. Verifies app/node_modules and Playwright Chromium.
  4. Checks Antigravity CLI ('agy') authentication status.
#>
[CmdletBinding()]
param(
    [switch]$SkipBlender,
    [string]$BlenderPath = ""
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root 'app'

Push-Location $Root
try {
    Write-Host "`n[v6-prep] Checking git branch state..." -ForegroundColor Cyan
    $currentBranch = (git rev-parse --abbrev-ref HEAD).Trim()
    if ($currentBranch -ne 'v6-living-citadel') {
        $branchExists = git branch --list v6-living-citadel
        if ($branchExists) {
            Write-Host "[v6-prep] Switching to existing branch 'v6-living-citadel'..."
            git checkout v6-living-citadel
        } else {
            Write-Host "[v6-prep] Creating fresh branch 'v6-living-citadel' from '$currentBranch'..."
            git checkout -b v6-living-citadel
        }
    } else {
        Write-Host "[v6-prep] Already on branch 'v6-living-citadel'."
    }

    if (-not $SkipBlender) {
        if (-not $BlenderPath) {
            $cmd = Get-Command blender -ErrorAction SilentlyContinue
            if ($cmd) {
                $BlenderPath = $cmd.Source
            } else {
                $candidates = @(
                    "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe",
                    "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe",
                    "C:\Program Files\Blender Foundation\Blender 4.4\blender.exe"
                )
                $BlenderPath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
            }
        }

        if ($BlenderPath -and (Test-Path $BlenderPath)) {
            Write-Host "`n[v6-prep] Running Blender 5.1 V6 Citadel & Colossus upgrade..." -ForegroundColor Cyan
            $ScriptPath = Join-Path $Root 'blender\upgrade_v6_citadel.py'
            $ModelsDir = Join-Path $AppDir 'public\assets\models'
            & $BlenderPath --background --factory-startup --python-exit-code 1 --python $ScriptPath -- --models $ModelsDir
            if ($LASTEXITCODE -ne 0) { throw "Blender upgrade_v6_citadel.py failed with exit code $LASTEXITCODE" }
            Write-Host "[v6-prep] Blender V6 GLBs generated successfully." -ForegroundColor Green
        } else {
            Write-Warning "[v6-prep] Blender executable not found on PATH or standard Program Files paths. Pass -BlenderPath or let Antigravity run blender/upgrade_v6_citadel.py."
        }
    }

    Write-Host "`n[v6-prep] Verifying Node & Playwright Chromium in app/..." -ForegroundColor Cyan
    Push-Location $AppDir
    try {
        if (-not (Test-Path (Join-Path $AppDir 'node_modules'))) {
            npm install --no-fund --no-audit
            if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
        }
        if (-not (Test-Path (Join-Path $AppDir 'node_modules\playwright-core\cli.js'))) {
            npm install --no-save --no-fund --no-audit playwright-core
        }
        node (Join-Path $AppDir 'node_modules\playwright-core\cli.js') install chromium
    } finally {
        Pop-Location
    }

    Write-Host "`n[v6-prep] Checking Antigravity CLI ('agy') status..." -ForegroundColor Cyan
    if (Get-Command agy -ErrorAction SilentlyContinue) {
        $ver = (& agy --version) 2>&1
        Write-Host "[v6-prep] Found agy: $ver" -ForegroundColor Green
        & agy login --status 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[v6-prep] agy OAuth session is authenticated." -ForegroundColor Green
        } else {
            Write-Warning "[v6-prep] agy is not logged in yet. Run 'agy login' once before launching."
        }
    } else {
        Write-Warning "[v6-prep] 'agy' CLI not found on PATH. You can still run the prompts directly in Antigravity Desktop App (Gemini 4 Hydrogen)."
    }

    Write-Host "`n[v6-prep] READY! Next step: pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 1" -ForegroundColor Green
}
finally {
    Pop-Location
}
