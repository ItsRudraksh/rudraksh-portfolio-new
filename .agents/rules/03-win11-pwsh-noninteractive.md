---
trigger: always_on
---

# Windows 11 PowerShell 7.7.0 Non-Interactive Execution Rules

1. **Shell Syntax**: Use PowerShell 7.7.0 (`pwsh`) idioms (`Join-Path`, `Test-Path`, `New-Item -ItemType Directory -Force`, `Remove-Item -Recurse -Force`). Never use `export VAR=val`; use `$env:VAR = "val"`.
2. **npx & shadcn**: Always pass `-y` to `npx` (`npx -y shadcn@latest ...`) and both `--yes --overwrite` to `shadcn add`.
3. **Quoting `@` Registry Slugs**: Always single-quote `@namespace/slug` in PowerShell (e.g., `'@react-bits/GlassSurface-TS-TW'`) so PowerShell does not parse `@` as splatting.
4. **Environment Variables**: Always set `$env:CI = "true"` and `$env:npm_config_yes = "true"` before package installations.
