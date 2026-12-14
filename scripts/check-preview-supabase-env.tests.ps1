#Requires -Version 5.1
# Local tests for diagnostic helpers (no network, no secrets).
# Run: powershell -NoProfile -File scripts/check-preview-supabase-env.tests.ps1

$ErrorActionPreference = "Stop"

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

# curl.exe must exist on Windows 10+ (script depends on it for Authorization).
$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
Assert-True ($null -ne $curl) "curl.exe available"

# Prove PS 5.1 WebRequestSession can drop Authorization when set via Headers hashtable
# on some hosts; our script must not use Invoke-WebRequest for this call.
$scriptPath = Join-Path $PSScriptRoot "check-preview-supabase-env.ps1"
$src = Get-Content -LiteralPath $scriptPath -Raw
Assert-True ($src -match 'curl\.exe') "script references curl.exe"
# Allow mentioning Invoke-WebRequest in comments/NOTES only — must not call it.
$iwrCalls = [regex]::Matches($src, '(?m)^\s*\$?\w*\s*=?\s*Invoke-WebRequest\b')
Assert-True ($iwrCalls.Count -eq 0) "script does not call Invoke-WebRequest"
Assert-True ($src -match 'authProbe') "script prints authProbe"
Assert-True ($src -match 'secretConfigured') "script surfaces secretConfigured"
Assert-True ($src -match 'bearerProvided') "script surfaces bearerProvided"
Assert-True ($src -notmatch 'Write-Host \$secret') "script never Write-Hosts secret variable"

# Parse a fake 401 JSON the way the script does (ConvertFrom-Json).
$fake401 = '{"error":"Non autorisé.","authProbe":{"secretConfigured":true,"secretLengthValid":true,"bearerProvided":false,"authorizationFormatValid":false}}'
$parsed = $fake401 | ConvertFrom-Json
Assert-True ($parsed.authProbe.bearerProvided -eq $false) "parse bearerProvided false"
Assert-True ($parsed.authProbe.secretConfigured -eq $true) "parse secretConfigured true"
Assert-True ($parsed.authProbe.authorizationFormatValid -eq $false) "parse authorizationFormatValid false"

function Test-VercelProtectionBody {
  param([string]$Body)
  if (-not $Body) { return $false }
  return [bool](
    ($Body -match 'Protected by Vercel Authentication') -or
    ($Body -match 'vercel_auth_enabled') -or
    (($Body -match '"code"\s*:\s*"401"') -and ($Body -match 'Protected deployment'))
  )
}

function Get-SafeHttpFailureLabel {
  param([Nullable[int]]$StatusCode, [string]$Body)
  if (Test-VercelProtectionBody -Body $Body) { return "vercel_protection" }
  if ($Body -match "(?i)vercel.*authentication|sso-api") { return "vercel_protection" }
  if ($StatusCode -eq 401 -or $StatusCode -eq 403) { return "auth_rejected" }
  if ($StatusCode -eq 404) { return "not_found" }
  if ($StatusCode -eq 405) { return "method_not_allowed" }
  if ($StatusCode -ge 500) { return "server_error" }
  if ($StatusCode) { return "http_$StatusCode" }
  return "request_failed"
}

$vercel401 = '{"message":"Protected by Vercel Authentication","protection":{"vercel_auth_enabled":true},"error":{"message":"Protected deployment","code":"401"}}'
$app401 = '{"error":"Non autorisé.","authProbe":{"secretConfigured":true,"secretLengthValid":true,"bearerProvided":true,"authorizationFormatValid":true}}'
Assert-True ((Test-VercelProtectionBody -Body $vercel401) -eq $true) "detect Vercel protection JSON"
Assert-True ((Test-VercelProtectionBody -Body $app401) -eq $false) "app 401 is not Vercel protection"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 401 -Body $vercel401) -eq "vercel_protection") "Vercel 401 -> vercel_protection"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 401 -Body $app401) -eq "auth_rejected") "app 401 -> auth_rejected"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 401 -Body "") -eq "auth_rejected") "empty 401 -> auth_rejected"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 500 -Body "") -eq "server_error") "500 -> server_error"

if ($failed -gt 0) {
  Write-Host "RESULT=FAIL $failed test(s)" -ForegroundColor Red
  exit 1
}
Write-Host "RESULT=PASS check-preview-supabase-env helper tests"
exit 0
