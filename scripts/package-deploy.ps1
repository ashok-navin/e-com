# Builds drbeepys-deploy.zip for cPanel / Passenger.
# Run after `npm run build`:  npm run zip
#
# Runtime data, secrets and personal data in src/data are NOT packaged. Extracting the archive over an
# existing deployment therefore never overwrites live orders, customers, credentials or the session secret.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path ".next")) { throw "Run 'npm run build' first (.next not found)." }

$excludeData = @(
  "session-secret.txt", "admin-credentials.json", "custom-customers.json", "custom-orders.json",
  "subscribers.json", "custom-messages.json", "pending-checkouts.json", "password-resets.json",
  "checkout-feedback.json", "notifications-data.json", "email-campaigns.json", "ai-image-jobs.json",
  "ai-studio-settings.json"
)

$stage = Join-Path $env:TEMP ("drbeppys-deploy-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $stage | Out-Null
try {
  New-Item -ItemType Directory -Force -Path "tmp" | Out-Null
  Set-Content -Path "tmp/restart.txt" -Value (Get-Date).ToString()
  Remove-Item -Recurse -Force ".next/cache" -ErrorAction SilentlyContinue

  foreach ($item in @(".next", "public", "src", "tmp", "db", "scripts", "server.js", "app.js", "package.json", "package-lock.json", "next.config.mjs")) {
    Copy-Item -Recurse -Force -Path $item -Destination $stage
  }
  foreach ($f in $excludeData) {
    Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $stage "src/data/$f")
  }

  if (Test-Path "drbeepys-deploy.zip") { Remove-Item -Force "drbeepys-deploy.zip" }
  Compress-Archive -Path (Join-Path $stage "*") -DestinationPath "drbeepys-deploy.zip"
  Write-Host "Created drbeepys-deploy.zip (runtime data and secrets excluded)."
} finally {
  Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
}
