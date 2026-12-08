# Install the Queensland layers pack into a God's Eye View install.
# Windows, PowerShell, no admin, no network beyond the globe itself.
# Usage:
#   .\install-queensland-layers.ps1 -GodsEyeViewPath C:\Users\you\gods-eye-view
# It prints everything it does, copies the pack, prints the main.js hook
# block for you to add by hand (it does not edit main.js itself), and
# runs the pack tests.
# Read it before you run it. Stop the God's Eye View server first.
param(
  [Parameter(Mandatory = $true)]
  [string]$GodsEyeViewPath
)

$ErrorActionPreference = 'Stop'
$PackSource = Join-Path $PSScriptRoot 'queensland-layers'
$AddonsDir = Join-Path $GodsEyeViewPath 'addons'
$Dest = Join-Path $AddonsDir 'queensland-layers'

if (-not (Test-Path (Join-Path $GodsEyeViewPath 'src\main.js'))) {
  throw "Not a God's Eye View folder: no src\main.js under $GodsEyeViewPath"
}
if (-not (Test-Path (Join-Path $PackSource 'index.mjs'))) {
  throw "Pack not found next to this script: $PackSource"
}

New-Item -ItemType Directory -Force -Path $AddonsDir | Out-Null
Write-Host "Copying queensland-layers -> $Dest"
Copy-Item -Recurse -Force $PackSource $Dest

$MainJs = Join-Path $GodsEyeViewPath 'src\main.js'
$Text = Get-Content -Raw $MainJs
if ($Text -notmatch 'queensland-layers') {
  Write-Host 'Hook NOT added automatically: src\main.js needs one guarded dynamic import after the app starts.'
  Write-Host 'Add this to src\main.js (see INSTALL.md and the pack README, "How it plugs in"):'
  Write-Host @"
.then(() => {
  return import('../addons/queensland-layers/index.mjs')
    .then((pack) => pack.installQueenslandLayers())
    .catch(() => {});
})
"@
  Write-Host 'The script does not edit main.js itself, because the hook belongs inside the startup chain, not at the end of the file.'
} else {
  Write-Host 'Hook already present in src\main.js — left as it is.'
}

$TestsFile = Join-Path $GodsEyeViewPath 'scripts\run-unit-tests.mjs'
if ((Test-Path $TestsFile) -and ((Get-Content -Raw $TestsFile) -notmatch "'addons'")) {
  Write-Host "Note: add 'addons' to UNIT_TEST_ROOTS in scripts\run-unit-tests.mjs if you want the pack tests in npm test."
}

Write-Host 'Running pack tests...'
Push-Location $GodsEyeViewPath
node --test addons/queensland-layers/*.test.mjs
Pop-Location
Write-Host 'Done. Start the server, open http://localhost:4173, click QLD Layers, read and accept the disclaimer.'
