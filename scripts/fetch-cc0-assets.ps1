#Requires -Version 7.0
$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$HdrDir = Join-Path $Root "app/public/assets/hdr"
$Cc0Dir = Join-Path $Root "assets/cc0"
New-Item -ItemType Directory -Path $HdrDir -Force | Out-Null
New-Item -ItemType Directory -Path $Cc0Dir -Force | Out-Null

$Headers = @{ "User-Agent" = "SignalZeroAssetPipeline/2.0 (Windows11-PWSH)" }

Write-Host "=== Fetching CC0 Poly Haven HDRIs & Sculptural Assets (Zero Auth) ===" -ForegroundColor Green

$Hdris = @("empty_warehouse_01", "brown_photostudio_02", "kiara_1_dawn")
foreach ($slug in $Hdris) {
    $outFile = Join-Path $HdrDir "$($slug)_2k.hdr"
    if (Test-Path $outFile) {
        Write-Host "[CACHED] $slug`_2k.hdr" -ForegroundColor DarkGray
        continue
    }
    try {
        $files = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$slug" -Headers $Headers -TimeoutSec 20
        $url = $files.hdri."2k".hdr.url
        if (-not $url) { $url = $files.hdri."1k".hdr.url }
        Write-Host "[DOWNLOADING] $slug -> $outFile" -ForegroundColor Cyan
        Invoke-WebRequest -Uri $url -Headers $Headers -OutFile $outFile -TimeoutSec 60
    } catch {
        Write-Warning "Could not fetch HDRI '$slug': $($_.Exception.Message)"
    }
}

# Fetch CC0 sculptural marble bust for Stage 1 & 2 focal silhouette
$BustGlb = Join-Path $Cc0Dir "marble_bust_01_2k.glb"
if (-not (Test-Path $BustGlb)) {
    try {
        $files = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/marble_bust_01" -Headers $Headers -TimeoutSec 20
        $gltfUrl = $files.gltf."2k".gltf.url
        if ($gltfUrl) {
            Write-Host "[DOWNLOADING] CC0 marble_bust_01 (2k glTF)..." -ForegroundColor Cyan
            $bustOut = Join-Path $Cc0Dir "marble_bust_01.gltf"
            Invoke-WebRequest -Uri $gltfUrl -Headers $Headers -OutFile $bustOut -TimeoutSec 60
            # Download included bin/textures referenced in Poly Haven include map
            if ($files.gltf."2k".gltf.include) {
                $files.gltf."2k".gltf.include.PSObject.Properties | ForEach-Object {
                    $rel = $_.Name
                    $incUrl = $_.Value.url
                    $incPath = Join-Path $Cc0Dir $rel
                    New-Item -ItemType Directory -Path (Split-Path -Parent $incPath) -Force | Out-Null
                    Invoke-WebRequest -Uri $incUrl -Headers $Headers -OutFile $incPath -TimeoutSec 60
                }
            }
        }
    } catch {
        Write-Warning "Optional CC0 marble_bust_01 download skipped: $($_.Exception.Message)"
    }
}

Write-Host "=== CC0 HDRI & Asset Fetch Complete! ===" -ForegroundColor Green
