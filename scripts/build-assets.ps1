#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$RawModels = Join-Path $Root "app/public/assets/models-raw"
$FinalModels = Join-Path $Root "app/public/assets/models"
New-Item -ItemType Directory -Path $RawModels -Force | Out-Null
New-Item -ItemType Directory -Path $FinalModels -Force | Out-Null

$BlenderCmd = Get-Command blender -ErrorAction SilentlyContinue
if (-not $BlenderCmd) {
    throw "Blender not found in PATH. Install Blender 4.2+ or add it to PATH."
}

$BaselineAssets = Join-Path $Root "assets"
$PublicAssets = Join-Path $Root "app/public/assets"
if (Test-Path $BaselineAssets) {
    New-Item -ItemType Directory -Path $PublicAssets -Force | Out-Null
    Copy-Item -Path (Join-Path $BaselineAssets "*") -Destination $PublicAssets -Recurse -Force
}

Write-Host "=== Running Headless Blender Asset Pipeline (RTX 3050 4GB VRAM Safe) ===" -ForegroundColor Green
& blender --background --factory-startup --python-exit-code 1 --python (Join-Path $Root "blender/generate_all_assets.py") -- --out $RawModels
if ($LASTEXITCODE -ne 0) {
    throw "Blender asset generation failed with exit code $LASTEXITCODE."
}

Write-Host "=== Optimizing GLB Meshes with Draco Compression (Preserving Node Hierarchy & Names) ===" -ForegroundColor Cyan
Get-ChildItem -Path $RawModels -Filter "*.glb" | ForEach-Object {
    $outFile = Join-Path $FinalModels $_.Name
    Write-Host "Compressing $($_.Name)..." -ForegroundColor Yellow
    npx -y @gltf-transform/cli optimize $_.FullName $outFile --compress draco --texture-compress webp --join false --palette false --simplify false --instance false
    if ($LASTEXITCODE -ne 0) {
        throw "gltf-transform optimization failed for $($_.Name)."
    }
    $bytes = (Get-Item $outFile).Length
    $kb = [math]::Round($bytes / 1KB, 1)
    if ($bytes -gt 1572864) {
        throw "$($_.Name) exceeds 1.5 MB ceiling ($kb KB)."
    }
    Write-Host "  -> $($_.Name): $kb KB" -ForegroundColor Green
}

Remove-Item -Path $RawModels -Recurse -Force
Write-Host "=== 3D Asset Pipeline Complete! ===" -ForegroundColor Green
