#Requires -Version 5.1
<#
.SYNOPSIS
  Diagnostic Preview : GET /api/ops/supabase-env — résumé sécurisé uniquement.

.NOTES
  - CRON_SECRET : saisie masquée ou $env:CRON_SECRET déjà défini (jamais écrit sur disque par ce script).
  - N'affiche jamais le secret, les headers, ni le détail brut des exceptions HTTP.
  - Cible uniquement le domaine Vercel Preview stripe-test attendu.
  - Aucune écriture SQL / aucun appel direct à Supabase.
  - Règles URL : scripts/preview-deploy-url.ps1 ↔ lib/ops/preview-deploy-url.ts

.EXAMPLE
  .\scripts\check-preview-supabase-env.ps1
#>

param(
  [string]$PreviewBaseUrl = $env:PREVIEW_BASE_URL
)

$ErrorActionPreference = "Stop"

$guardPath = Join-Path $PSScriptRoot "preview-deploy-url.ps1"
. $guardPath

$script:ExpectedAdminSupabaseHost = "livffvwtlwlyrfqetbwz.supabase.co"

function Get-CronSecretSecure {
  if ($env:CRON_SECRET -and $env:CRON_SECRET.Trim().Length -ge 16) {
    return $env:CRON_SECRET.Trim()
  }
  $secure = Read-Host -AsSecureString "Collez CRON_SECRET Preview (saisie masquee)"
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $plain = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  }
  finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  if (-not $plain -or $plain.Trim().Length -lt 16) {
    throw "CRON_SECRET manquant ou trop court."
  }
  return $plain.Trim()
}

function Get-SafeHttpFailureLabel {
  param($ErrorRecord)

  $status = $null
  try {
    $resp = $ErrorRecord.Exception.Response
    if ($resp -and $resp.StatusCode) {
      $status = [int]$resp.StatusCode
    }
  }
  catch {
    $status = $null
  }

  if ($status -eq 401 -or $status -eq 403) { return "auth_rejected" }
  if ($status -eq 404) { return "not_found" }
  if ($status -eq 405) { return "method_not_allowed" }
  if ($status -ge 500) { return "server_error" }
  if ($status) { return "http_$status" }

  $msg = [string]$ErrorRecord.Exception.Message
  if ($msg -match "(?i)401|unauthorized|non autoris") { return "auth_rejected" }
  if ($msg -match "(?i)302|sso|authentication") { return "vercel_sso" }
  if ($msg -match "(?i)timed out|timeout") { return "timeout" }
  if ($msg -match "(?i)SSL|TLS|certificate") { return "tls_error" }
  if ($msg -match "(?i)name resolution|DNS|inconnu") { return "dns_error" }
  return "request_failed"
}

# --- URL gate (before any network / secret use) ---
if (-not $PreviewBaseUrl -or $PreviewBaseUrl.Trim().Length -eq 0) {
  $PreviewBaseUrl = "https://$script:ExpectedPreviewDeployHost"
}

$urlCheck = Test-AllowedPreviewDeployUrl -Raw $PreviewBaseUrl
if (-not $urlCheck.Ok) {
  Write-Host ("RESULT=FAIL url_refusee reason={0}" -f $urlCheck.Reason) -ForegroundColor Red
  exit 3
}
$PreviewBaseUrl = $urlCheck.Origin

$secret = $null
$bypass = $null
$headers = $null

try {
  $secret = Get-CronSecretSecure
  if ($env:VERCEL_AUTOMATION_BYPASS_SECRET) {
    $bypass = $env:VERCEL_AUTOMATION_BYPASS_SECRET.Trim()
  }

  $headers = @{
    Authorization = "Bearer $secret"
    Accept        = "application/json"
  }
  if ($bypass) {
    $headers["x-vercel-protection-bypass"] = $bypass
    $headers["x-vercel-set-bypass-cookie"] = "true"
  }

  $uri = "$PreviewBaseUrl/api/ops/supabase-env"
  $response = Invoke-WebRequest -Uri $uri -Headers $headers -Method GET -UseBasicParsing
  $data = $response.Content | ConvertFrom-Json

  $summary = [ordered]@{
    httpStatus            = [int]$response.StatusCode
    previewValidated      = [bool]$data.previewValidated
    ok                    = [bool]$data.ok
    adminAllowed          = [bool]$data.admin.allowed
    adminHost             = [string]$data.admin.host
    adminSource           = [string]$data.admin.source
    usesPreviewProject    = [bool]$data.admin.usesPreviewProject
    usesProductionProject = [bool]$data.admin.usesProductionProject
    hostsMatch            = $data.audit.hostsMatch
    deployEnv             = [string]$data.audit.deployEnv
    expectedPreviewHost   = [string]$data.expectedPreviewHost
    blockedReason         = $data.admin.blockedReason
  }

  $summary | ConvertTo-Json -Depth 4

  $pass =
    $summary.previewValidated -eq $true -and
    $summary.adminAllowed -eq $true -and
    $summary.usesPreviewProject -eq $true -and
    $summary.usesProductionProject -eq $false -and
    $summary.adminHost -eq $script:ExpectedAdminSupabaseHost

  if ($pass) {
    Write-Host "RESULT=PASS admin Preview confirme." -ForegroundColor Green
    exit 0
  }

  Write-Host "RESULT=FAIL configuration Preview non validee." -ForegroundColor Red
  exit 2
}
catch {
  $label = Get-SafeHttpFailureLabel -ErrorRecord $_
  Write-Host ("RESULT=FAIL {0}" -f $label) -ForegroundColor Red
  exit 1
}
finally {
  $secret = $null
  $bypass = $null
  $headers = $null
  Remove-Variable secret, bypass, headers -ErrorAction SilentlyContinue
  [GC]::Collect()
}
