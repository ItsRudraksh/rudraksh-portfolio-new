$ErrorActionPreference = 'Stop'
Write-Host "=== SIGNAL // ZERO V4 — Fetching & Mastering CC0 Studio Foley (< 1.2 MB) ===" -ForegroundColor Cyan

$root = Split-Path -Parent $PSScriptRoot
$rawDir = Join-Path $root "assets\audio_raw"
$outDir = Join-Path $root "app\public\assets\audio"
New-Item -ItemType Directory -Force $rawDir, $outDir | Out-Null

$sources = @{
  "fx_glass_shatter" = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/lavender-cc0-sounds/75-cc0-breaking-falling-hit-sfx/bfh1_glass_breaking_01.ogg"
  "fx_ice_crack"     = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/lavender-cc0-sounds/75-cc0-breaking-falling-hit-sfx/bfh1_breaking_01.ogg"
  "fx_sub_boom"      = "https://raw.githubusercontent.com/wyzowl/sfx-kit/main/sounds/booms-and-bass/bass-sub-drop-medium.wav"
  "fx_cinematic_hit" = "https://raw.githubusercontent.com/wyzowl/sfx-kit/main/sounds/cinematic-hits/cinematic-slam-big.wav"
  "fx_whoosh"        = "https://raw.githubusercontent.com/wyzowl/sfx-kit/main/sounds/whooshes/whoosh-fast-soft.wav"
  "fx_ui_click"      = "https://raw.githubusercontent.com/wyzowl/sfx-kit/main/sounds/interface/click-button-soft.wav"
  "fx_ui_confirm"    = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/kenney-interface-sounds/confirmation_001.wav"
  "fx_fire_burn"     = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/redeclipse-ambience/fire_loop.ogg"
  "amb_obsidian"     = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/soundkit/music-beds/cinematic-synth-pad.mp3"
  "amb_citadel"      = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/soundkit/music-beds/ambient-arp-pad.mp3"
  "amb_ocean"        = "https://raw.githubusercontent.com/Robj1925/free-sfx-library/main/sounds/lavender-cc0-sounds/40-cc0-water-splash-slime-sfx/loop_water_01.ogg"
}

foreach ($k in $sources.Keys) {
  $ext = [System.IO.Path]::GetExtension($sources[$k])
  $inFile = Join-Path $rawDir "$k$ext"
  if (-not (Test-Path $inFile) -or (Get-Item $inFile).Length -eq 0) {
    Write-Host " -> Fetching $k$ext"
    Invoke-WebRequest -Uri $sources[$k] -OutFile $inFile -UseBasicParsing
  } else {
    Write-Host " -> Using cached $k$ext"
  }

  $isAmb = $k.StartsWith("amb_")
  $af = if ($isAmb) {
    "loudnorm=I=-20:TP=-2,afade=t=in:d=1.2,afade=t=out:st=22.5:d=1.5"
  } else {
    "loudnorm=I=-16:TP=-1.5"
  }
  $durArgs = if ($isAmb) { @("-t", "24") } else { @() }
  $br = if ($isAmb) { "72k" } else { "64k" }
  $ch = if ($k -in @("fx_ui_click", "fx_ui_confirm", "fx_ice_crack", "fx_fire_burn")) { "1" } else { "2" }

  & ffmpeg -y -v error -i $inFile @durArgs -af $af -ar 44100 -ac $ch -c:a libvorbis -b:a $br (Join-Path $outDir "$k.ogg")
  & ffmpeg -y -v error -i $inFile @durArgs -af $af -ar 44100 -ac $ch -c:a libmp3lame -b:a $br (Join-Path $outDir "$k.mp3")
}

$totalKb = [math]::Round(((Get-ChildItem $outDir -Filter *.ogg | Measure-Object -Property Length -Sum).Sum / 1KB), 1)
Write-Host "[OK] Mastered 11 CC0 cues ($totalKb KB total OGG payload) -> $outDir" -ForegroundColor Green
