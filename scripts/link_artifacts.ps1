# Create the ignored `artifacts` junction in this clone or worktree. Safe to re-run.
#   powershell -ExecutionPolicy Bypass -File scripts\link_artifacts.ps1 [-Target D:\artifacts\bayes-inverse-imaging]
param([string]$Target = "")
$ErrorActionPreference = "Stop"
$root = (git -C $PSScriptRoot rev-parse --show-toplevel).Trim()
$common = (git -C $root rev-parse --path-format=absolute --git-common-dir).Trim()
$project = Split-Path (Split-Path $common -Parent) -Leaf
if (-not $Target) { $Target = Join-Path $HOME "artifacts\$project" }
$link = Join-Path $root "artifacts"

$item = Get-Item $link -Force -ErrorAction SilentlyContinue
if ($item -and $item.LinkType) {
    Write-Host "Link exists: $link -> $($item.Target)"
} elseif ($item) {
    Write-Error "$link is a real folder, not a link. Move its contents into $Target first."
} else {
    New-Item -ItemType Directory -Force -Path (Join-Path $Target "backups"), (Join-Path $Target "data") | Out-Null
    New-Item -ItemType Junction -Path $link -Target $Target | Out-Null
    Write-Host "Created: $link -> $Target"
}
