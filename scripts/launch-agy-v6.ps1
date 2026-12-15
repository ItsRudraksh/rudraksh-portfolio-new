#Requires -Version 7.0
<#
.SYNOPSIS
  Launches Antigravity CLI ('agy' / Gemini 4 Hydrogen) for a specific SIGNAL // ZERO V6 Phase
  and optionally runs the 3-device hardware WebGL2 visual QA capture afterward.
.EXAMPLE
  pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 1
.EXAMPLE
  pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 2 -Unattended
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet(1, 2, 3)]
    [int]$Phase,

    [ValidateSet('accept-edits', 'auto', 'plan')]
    [string]$Mode = 'accept-edits',

    [ValidateSet('medium', 'high', 'xhigh')]
    [string]$Effort = 'high',

    [string]$Model = 'gemini-4-hydrogen',

    [switch]$Unattended,
    [switch]$SkipPostCapture
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$AppDir = Join-Path $Root 'app'
$PromptFile = Join-Path $Root "HANDOFF_PROMPT_V6_PHASE$Phase.md"

if (-not (Test-Path $PromptFile)) {
    throw "Prompt file not found: $PromptFile"
}

if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    Write-Warning "'agy' CLI not found in PATH."
    Write-Host "Open this repo in Antigravity Desktop App (Model: Gemini 4 Hydrogen, Effort: High) and paste:" -ForegroundColor Yellow
    Write-Host "  $PromptFile" -ForegroundColor Green
    exit 0
}

# Verify we are on the isolated V6 branch before running
Push-Location $Root
try {
    $branch = (git rev-parse --abbrev-ref HEAD).Trim()
    if ($branch -eq 'main' -or $branch -eq 'master') {
        throw "Refusing to run V6 on '$branch'. Run .\scripts\prepare-v6-workspace.ps1 first to switch to 'v6-living-citadel'."
    }

    $PromptText = Get-Content -Path $PromptFile -Raw
    $agyArgs = @('--model', $Model, '--effort', $Effort, '--mode', $Mode)
    if ($Unattended) {
        Write-Host "[v6-launch] Unattended mode enabled (--dangerously-skip-permissions) on branch '$branch'." -ForegroundColor Yellow
        $agyArgs += '--dangerously-skip-permissions'
    }
    $agyArgs += @('-p', $PromptText)

    Write-Host "`n[v6-launch] Starting Antigravity CLI — SIGNAL // ZERO V6 Phase $Phase ($Model | $Effort | $Mode)..." -ForegroundColor Green
    & agy @agyArgs
    if ($LASTEXITCODE -ne 0) {
        throw "agy exited with code $LASTEXITCODE on Phase $Phase."
    }

    if (-not $SkipPostCapture) {
        Write-Host "`n[v6-launch] Running post-Phase $Phase 3-device hardware WebGL2 visual QA capture..." -ForegroundColor Cyan
        Push-Location $AppDir
        try {
            npm run audit:capture
        } finally {
            Pop-Location
        }
    }

    Write-Host "`n[v6-launch] Phase $Phase complete! Inspect Downloads\signal-zero-v5-audit-bundle.zip (or upload it to review) before running Phase $($Phase + 1)." -ForegroundColor Green
}
finally {
    Pop-Location
}
