#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$PromptFile = Join-Path $Root "HANDOFF_PROMPT.md"

if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    Write-Warning "'agy' CLI not found in PATH. Open this folder in Google Antigravity Desktop App, pick Gemini 4 Hydrogen (Extra), and paste HANDOFF_PROMPT.md."
    exit 0
}

Write-Host "Launching Google Antigravity CLI (Gemini 4 Hydrogen | Extra High Effort | Auto Mode)..." -ForegroundColor Green
$PromptText = Get-Content -Path $PromptFile -Raw
& agy --model gemini-4-hydrogen --effort xhigh --mode auto -p $PromptText
