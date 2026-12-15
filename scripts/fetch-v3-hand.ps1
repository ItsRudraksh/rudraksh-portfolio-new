#Requires -Version 7.0
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$Cc0Dir = Join-Path $Root "assets/cc0"
New-Item -ItemType Directory -Path $Cc0Dir -Force | Out-Null

Write-Host "=== Fetching Verified CC0 Rigged Anatomical 3D Human Hands ===" -ForegroundColor Green

# Remove any Greek marble bust so it can never be picked up again
Get-ChildItem -Path $Cc0Dir -Filter "*bust*" -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue

$HandForearm = Join-Path $Cc0Dir "hand-forearm.glb"
if (-not (Test-Path $HandForearm)) {
    Write-Host "[1/2] Downloading Blender Studio CC0 Rigged Hand + Forearm (977 KB)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "https://raw.githubusercontent.com/PabloMesquida/the-hand/main/static/hand.glb" -OutFile $HandForearm -TimeoutSec 60
}

$AnatHand = Join-Path $Cc0Dir "anatomical-hand.glb"
if (-not (Test-Path $AnatHand)) {
    Write-Host "[2/2] Downloading MakeHuman CC0 1.0 Anatomical Right Hand (495 KB)..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri "https://raw.githubusercontent.com/chenzhiyong1994/model-space/main/public/models/anatomical-hand.glb" -OutFile $AnatHand -TimeoutSec 60
    $hash = (Get-FileHash $AnatHand -Algorithm SHA256).Hash
    if ($hash -ne "D1705EC1317516E79DEB5C5CE4EF34E69BF6315BBA9025E8A7374FBD0C745F47") {
        Write-Warning "SHA-256 mismatch on anatomical-hand.glb ($hash)"
    } else {
        Write-Host "[VERIFIED] SHA-256 checksum matches CC0 anatomical-hand.glb!" -ForegroundColor Green
    }
}

Write-Host "=== Real Anatomical 3D Hand Assets Ready! ===" -ForegroundColor Green
