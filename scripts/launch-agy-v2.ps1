#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$PromptFile = Join-Path $Root "HANDOFF_PROMPT_V2.md"

if (-not (Get-Command agy -ErrorAction SilentlyContinue)) {
    Write-Warning "'agy' CLI not found in PATH. Open this repo in Antigravity Desktop App, pick Gemini 4 Hydrogen (Extra), and paste HANDOFF_PROMPT_V2.md."
    exit 0
}

Write-Host "Launching Antigravity CLI — SIGNAL // ZERO PASS-2 (Gemini 4 Hydrogen | xhigh | auto)..." -ForegroundColor Green
$PromptText = Get-Content -Path $PromptFile -Raw
& agy --model gemini-4-hydrogen --effort xhigh --mode auto -p $PromptText
