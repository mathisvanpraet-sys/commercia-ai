#Requires -Version 5.1
# Local tests for diagnostic helpers (no Vercel network, no real secrets).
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

$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
Assert-True ($null -ne $curl) "curl.exe available"

$scriptPath = Join-Path $PSScriptRoot "check-preview-supabase-env.ps1"
$src = Get-Content -LiteralPath $scriptPath -Raw
Assert-True ($src -match 'curl\.exe') "script references curl.exe"
$iwrCalls = [regex]::Matches($src, '(?m)^\s*\$?\w*\s*=?\s*Invoke-WebRequest\b')
Assert-True ($iwrCalls.Count -eq 0) "script does not call Invoke-WebRequest"
Assert-True ($src -match 'authProbe') "script prints authProbe"
Assert-True ($src -match 'secretConfigured') "script surfaces secretConfigured"
Assert-True ($src -match 'bearerProvided') "script surfaces bearerProvided"
Assert-True ($src -notmatch 'Write-Host \$secret') "script never Write-Hosts secret variable"
# Critical: automation must NOT send set-bypass-cookie (causes 307 without -L).
Assert-True ($src -notmatch 'x-vercel-set-bypass-cookie:\s*true') "script does not send set-bypass-cookie: true"
Assert-True ($src -match 'x-vercel-protection-bypass:') "script sends protection-bypass header"
Assert-True ($src -match 'bypassMode=header_only') "script announces header_only bypass mode"
Assert-True ($src -match 'requestUrl=') "script prints requestUrl"
Assert-True ($src -notmatch '(?m)^\s*"-L"') "script does not use curl -L (header-only path)"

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
  if ($StatusCode -eq 307 -or $StatusCode -eq 302 -or $StatusCode -eq 308) {
    return "redirect_$StatusCode"
  }
  if ($StatusCode -ge 500) { return "server_error" }
  if ($StatusCode) { return "http_$StatusCode" }
  return "request_failed"
}

function Get-SafeRedirectSummary {
  param([string]$LocationHeader)
  if (-not $LocationHeader -or $LocationHeader.Trim().Length -eq 0) {
    return @{ Present = $false; Host = $null; Path = $null; HasQuery = $false }
  }
  try {
    $u = [Uri]$LocationHeader.Trim()
    return @{
      Present  = $true
      Host     = $u.Host
      Path     = $u.AbsolutePath
      HasQuery = ($u.Query -and $u.Query.Length -gt 0)
    }
  }
  catch {
    return @{ Present = $true; Host = "unparseable"; Path = $null; HasQuery = $false }
  }
}

$vercel401 = '{"message":"Protected by Vercel Authentication","protection":{"vercel_auth_enabled":true},"error":{"message":"Protected deployment","code":"401"}}'
$app401 = '{"error":"Non autorisé.","authProbe":{"secretConfigured":true,"secretLengthValid":true,"bearerProvided":true,"authorizationFormatValid":true}}'
Assert-True ((Test-VercelProtectionBody -Body $vercel401) -eq $true) "detect Vercel protection JSON"
Assert-True ((Test-VercelProtectionBody -Body $app401) -eq $false) "app 401 is not Vercel protection"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 401 -Body $vercel401) -eq "vercel_protection") "Vercel 401 -> vercel_protection"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 401 -Body $app401) -eq "auth_rejected") "app 401 -> auth_rejected"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 307 -Body "") -eq "redirect_307") "307 -> redirect_307"
Assert-True ((Get-SafeHttpFailureLabel -StatusCode 500 -Body "") -eq "server_error") "500 -> server_error"

$redir = Get-SafeRedirectSummary -LocationHeader "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app/api/ops/supabase-env?x-vercel-protection-bypass=FICTIONAL_SECRET"
Assert-True ($redir.Present -eq $true) "redirect summary present"
Assert-True ($redir.Host -eq "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app") "redirect host sanitized"
Assert-True ($redir.Path -eq "/api/ops/supabase-env") "redirect path sanitized"
Assert-True ($redir.HasQuery -eq $true) "redirect hasQuery true without printing query"

# Expected request URL from URL gate + path (static contract).
. (Join-Path $PSScriptRoot "preview-deploy-url.ps1")
$expectedUrl = "https://$script:ExpectedPreviewDeployHost/api/ops/supabase-env"
Assert-True ($expectedUrl -eq "https://commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app/api/ops/supabase-env") "exact request URL contract"

if ($failed -gt 0) {
  Write-Host "RESULT=FAIL $failed test(s)" -ForegroundColor Red
  exit 1
}
Write-Host "RESULT=PASS check-preview-supabase-env helper tests"
exit 0
