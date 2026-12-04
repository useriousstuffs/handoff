# Start the app against the real FNN testnet nodes (escrow 8227 / payer 8237).
# The mock backend stays available on 18227/18228 via `npm run dev`.
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$env:FIBER_RPC_URL = "http://127.0.0.1:8227"
$env:PAYER_RPC_URL = "http://127.0.0.1:8237"
$env:DEMO_MODE = "false"
$env:DEMO_PAYER = "true"
$env:DEMO_ASSET = "CKB"

Write-Host "Handoff -> real Fiber testnet (escrow $env:FIBER_RPC_URL, payer $env:PAYER_RPC_URL)"
Write-Host "Asset: $env:DEMO_ASSET. Demo payer button: $env:DEMO_PAYER."
npm run dev
