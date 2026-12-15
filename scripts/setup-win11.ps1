#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'
$env:NODE_OPTIONS = '--max-old-space-size=6144'

Write-Host "=== SIGNAL // ZERO — Windows 11 Preflight & Scaffold (PS $($PSVersionTable.PSVersion)) ===" -ForegroundColor Green

function Assert-Tool($Name, $Required = $true) {
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($cmd) {
        Write-Host "[OK] $Name -> $($cmd.Source)" -ForegroundColor Cyan
    } elseif ($Required) {
        throw "Required tool '$Name' not found in PATH."
    } else {
        Write-Warning "[OPTIONAL] '$Name' not found in PATH."
    }
}

Assert-Tool "node" $true
Assert-Tool "npm" $true
Assert-Tool "npx" $true
Assert-Tool "uv" $false
Assert-Tool "python" $false
Assert-Tool "blender" $false
Assert-Tool "ffmpeg" $false
Assert-Tool "agy" $false

$Root = Split-Path -Parent $PSScriptRoot
$Scaffold = Join-Path $Root "starter-scaffold"
$AppDir = Join-Path $Root "app"

if (-not (Test-Path $AppDir)) {
    Write-Host "Creating app/ workspace from starter-scaffold/..." -ForegroundColor Yellow
    Copy-Item -Path $Scaffold -Destination $AppDir -Recurse -Force
}

# Ensure destination directories exist before Copy-Item (ZIP omits empty dirs)
$DataDir = Join-Path $AppDir "src/data"
New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
Copy-Item -Path (Join-Path $Root "docs/PROJECTS_DATA.json") -Destination (Join-Path $DataDir "projects.json") -Force

$PublicAssets = Join-Path $AppDir "public/assets"
New-Item -ItemType Directory -Path $PublicAssets -Force | Out-Null
Copy-Item -Path (Join-Path $Root "assets/*") -Destination $PublicAssets -Recurse -Force

Push-Location $AppDir
try {
    Write-Host "Installing npm dependencies (non-interactive)..." -ForegroundColor Yellow
    npm install --no-audit --no-fund
    Write-Host "Ensuring Playwright Chromium is installed for QA gate..." -ForegroundColor Yellow
    npx -y playwright install chromium
} finally {
    Pop-Location
}

Write-Host "=== Setup complete! Next: pwsh -File scripts/install-ui-components.ps1 ===" -ForegroundColor Green
