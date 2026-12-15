#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$env:CI = 'true'
$env:npm_config_yes = 'true'

$Root = Split-Path -Parent $PSScriptRoot
$SkillsDir = Join-Path $Root ".agents/skills"
$ArchiveDir = Join-Path $Root "extras/archived-v1-skills"
New-Item -ItemType Directory -Path $ArchiveDir -Force | Out-Null

Write-Host "=== SIGNAL // ZERO — Pass-2 Skill Suite Installation (Win11 PS 7.7.0) ===" -ForegroundColor Green

# 1. Archive superseded v1 Drive skills so Antigravity stays safely under 20,000-token budget
$ToArchive = @("threejs-loaders", "threejs-interaction", "threejs-materials", "blender-pro-workflow", "blender-materials", "blender-export", "60fps-animation", "micro-interaction", "gsap-performance")
foreach ($s in $ToArchive) {
    $src = Join-Path $SkillsDir $s
    if (Test-Path $src) {
        Move-Item -Path $src -Destination (Join-Path $ArchiveDir $s) -Force
        Write-Host "[ARCHIVED] $s -> extras/archived-v1-skills/" -ForegroundColor DarkGray
    }
}

Push-Location $Root
try {
    # 2. Install auditable Blender 5.x, Three.js r186, Typography & Playwright skills (--copy prevents Win11 symlink errors)
    Write-Host "[1/4] Installing EL4CTEO/blender-skills (Blender 5.x)..." -ForegroundColor Cyan
    npx -y skills@latest add EL4CTEO/blender-skills `
        --skill blender-core blender-geometry-nodes blender-pbr-materials blender-texture-baking blender-export-pipelines blender-asset-qa `
        -a antigravity --copy -y

    Write-Host "[2/4] Installing CloudAI-X/threejs-skills (r186 + postprocessing)..." -ForegroundColor Cyan
    npx -y skills@latest add CloudAI-X/threejs-skills `
        --skill threejs-shaders threejs-postprocessing threejs-performance `
        -a antigravity --copy -y

    Write-Host "[3/4] Installing jakubkrehel/skills (typography + viewport QA)..." -ForegroundColor Cyan
    npx -y skills@latest add jakubkrehel/skills `
        --skill better-typography viewport-audit `
        -a antigravity --copy -y

    Write-Host "[4/4] Installing microsoft/playwright-cli..." -ForegroundColor Cyan
    npx -y skills@latest add microsoft/playwright-cli `
        --skill playwright-cli `
        -a antigravity --copy -y
} finally {
    Pop-Location
}

# 3. Audit every SKILL.md against Antigravity's 24 KB preload cap
Write-Host "=== Auditing .agents/skills/ against 24 KB preload cap ===" -ForegroundColor Yellow
$Oversized = 0
Get-ChildItem -Path $SkillsDir -Filter "SKILL.md" -Recurse | ForEach-Object {
    $kb = [math]::Round($_.Length / 1KB, 1)
    if ($_.Length -gt 24000) {
        Write-Warning "  [>24KB] $($_.Directory.Name)/SKILL.md ($kb KB)"
        $Oversized++
    } else {
        Write-Host "  [OK] $($_.Directory.Name)/SKILL.md ($kb KB)" -ForegroundColor Green
    }
}
Write-Host "=== Pass-2 Skills Ready! (Bundled: impeccable + 8 emilkowalski + remote suites; Oversized: $Oversized) ===" -ForegroundColor Green
