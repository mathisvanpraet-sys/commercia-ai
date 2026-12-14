#Requires -Version 5.1
# Local URL-gate tests (no network, no secrets).
# Run: powershell -NoProfile -File scripts/preview-deploy-url.tests.ps1

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "preview-deploy-url.ps1")

$failed = 0
function Assert-True($cond, $name) {
  if ($cond) {
    Write-Host "PASS $name"
  }
  else {
    Write-Host "FAIL $name" -ForegroundColor Red
    $script:failed++
  }
}

$allowed = "https://$script:ExpectedPreviewDeployHost"
$prod = "https://$script:ForbiddenProdSupabaseHost"

Assert-True ((Test-AllowedPreviewDeployUrl -Raw $allowed).Ok -eq $true) "exact Preview host allowed"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "$allowed/").Ok -eq $true) "trailing slash allowed"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "").Ok -eq $false) "empty rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "not-a-url").Ok -eq $false) "malformed rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "http://$script:ExpectedPreviewDeployHost").Ok -eq $false) "http rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "https://commercia-ai.vercel.app").Ok -eq $false) "other host rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw $prod).Ok -eq $false) "prod supabase host rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "$allowed/?x=$prod").Ok -eq $false) "prod host in query rejected"
Assert-True ((Test-AllowedPreviewDeployUrl -Raw "https://user:pass@$script:ExpectedPreviewDeployHost").Ok -eq $false) "credentials rejected"

$norm = Test-AllowedPreviewDeployUrl -Raw "$allowed/"
Assert-True ($norm.Ok -and $norm.Origin -eq $allowed) "origin normalized without trailing slash"

if ($failed -gt 0) {
  Write-Host "RESULT=FAIL $failed test(s)" -ForegroundColor Red
  exit 1
}
Write-Host "RESULT=PASS url gate tests"
exit 0
