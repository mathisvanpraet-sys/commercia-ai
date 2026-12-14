#Requires -Version 5.1
<#
.SYNOPSIS
  Diagnostic Preview : GET /api/ops/supabase-env — résumé sécurisé uniquement.

.NOTES
  - CRON_SECRET : saisie masquée ou $env:CRON_SECRET déjà défini (jamais écrit sur disque par ce script).
  - N'affiche jamais le secret, les headers, ni le détail brut des exceptions HTTP.
  - Utilise curl.exe (pas Invoke-WebRequest) pour garantir l'envoi du header Authorization
    sous Windows PowerShell 5.1, qui peut omettre Authorization via -Headers.
  - Si Deployment Protection (SSO) est actif, définir aussi VERCEL_AUTOMATION_BYPASS_SECRET
    en local (Protection Bypass for Automation). Sans bypass, RESULT=FAIL vercel_protection
    — la requête n'atteint jamais authorizeCronRequest / CRON_SECRET.
  - API automation : envoyer UNIQUEMENT x-vercel-protection-bypass (pas x-vercel-set-bypass-cookie).
    set-bypass-cookie provoque un 307 cookie-seed ; curl sans -L s'arrête sur http_307.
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

function Get-CurlExe {
  $cmd = Get-Command curl.exe -ErrorAction SilentlyContinue
  if (-not $cmd) {
    throw "curl.exe introuvable (requis pour envoyer Authorization de facon fiable)."
  }
  return $cmd.Source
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

function Invoke-OpsSupabaseEnvGet {
  param(
    [Parameter(Mandatory = $true)][string]$Uri,
    [Parameter(Mandatory = $true)][string]$BearerToken,
    [string]$BypassSecret
  )

  $curl = Get-CurlExe
  $bodyFile = [System.IO.Path]::GetTempFileName()
  $hdrFile = [System.IO.Path]::GetTempFileName()
  # Header-only bypass (official automation). Do NOT send x-vercel-set-bypass-cookie:
  # that option forces a 307 + Set-Cookie seed; this script does not follow redirects (-L).
  $argv = @(
    "-sS",
    "-D", $hdrFile,
    "-o", $bodyFile,
    "-w", "%{http_code}",
    "-H", "Accept: application/json",
    "-H", ("Authorization: Bearer {0}" -f $BearerToken)
  )
  if ($BypassSecret) {
    $argv += @(
      "-H", ("x-vercel-protection-bypass: {0}" -f $BypassSecret)
    )
  }
  $argv += $Uri

  try {
    $statusText = & $curl @argv
    if (-not $statusText -or $statusText -notmatch '^\d{3}$') {
      throw "curl_invalid_status"
    }
    $status = [int]$statusText
    $body = [System.IO.File]::ReadAllText($bodyFile)
    $location = $null
    foreach ($line in [System.IO.File]::ReadAllLines($hdrFile)) {
      if ($line -match '^(?i)location:\s*(.+)$') {
        $location = $Matches[1].Trim()
        break
      }
    }
    return @{
      StatusCode     = $status
      Body           = $body
      LocationHeader = $location
    }
  }
  finally {
    Remove-Item -LiteralPath $bodyFile -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $hdrFile -Force -ErrorAction SilentlyContinue
  }
}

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
  param(
    [Nullable[int]]$StatusCode,
    [string]$Body
  )

  # Edge SSO / Deployment Protection — request never reached authorizeCronRequest.
  if (Test-VercelProtectionBody -Body $Body) { return "vercel_protection" }
  if ($Body -match "(?i)vercel.*authentication|sso-api") { return "vercel_protection" }

  if ($StatusCode -eq 401 -or $StatusCode -eq 403) { return "auth_rejected" }
  if ($StatusCode -eq 404) { return "not_found" }
  if ($StatusCode -eq 405) { return "method_not_allowed" }
  # 307 with set-bypass-cookie was a common false failure before header-only fix.
  if ($StatusCode -eq 307 -or $StatusCode -eq 302 -or $StatusCode -eq 308) {
    return "redirect_$StatusCode"
  }
  if ($StatusCode -ge 500) { return "server_error" }
  if ($StatusCode) { return "http_$StatusCode" }

  if ($Body -match "(?i)login") { return "vercel_protection" }
  return "request_failed"
}

function Write-AuthProbeSafe {
  param($Probe)

  if (-not $Probe) { return }
  $sc = [bool]$Probe.secretConfigured
  $sl = [bool]$Probe.secretLengthValid
  $bp = [bool]$Probe.bearerProvided
  $af = [bool]$Probe.authorizationFormatValid
  Write-Host ("authProbe secretConfigured={0} secretLengthValid={1} bearerProvided={2} authorizationFormatValid={3}" -f $sc, $sl, $bp, $af)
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

try {
  $secret = Get-CronSecretSecure
  if ($env:VERCEL_AUTOMATION_BYPASS_SECRET) {
    $bypass = $env:VERCEL_AUTOMATION_BYPASS_SECRET.Trim()
  }

  # Presence only — never print bypass/secret values.
  Write-Host ("client bypassConfigured={0}" -f [bool]$bypass)
  Write-Host ("client bypassMode=header_only")

  $uri = "$PreviewBaseUrl/api/ops/supabase-env"
  Write-Host ("requestUrl={0}" -f $uri)
  $raw = Invoke-OpsSupabaseEnvGet -Uri $uri -BearerToken $secret -BypassSecret $bypass
  $status = [int]$raw.StatusCode
  $body = [string]$raw.Body
  $redir = Get-SafeRedirectSummary -LocationHeader ([string]$raw.LocationHeader)
  if ($redir.Present) {
    Write-Host ("redirect Location host={0} path={1} hasQuery={2}" -f $redir.Host, $redir.Path, $redir.HasQuery)
  }

  $data = $null
  try {
    if ($body -and $body.Trim().StartsWith("{")) {
      $data = $body | ConvertFrom-Json
    }
  }
  catch {
    $data = $null
  }

  if ($data -and $data.authProbe) {
    Write-AuthProbeSafe -Probe $data.authProbe
  }

  if ($status -ne 200) {
    $label = Get-SafeHttpFailureLabel -StatusCode $status -Body $body
    if ($label -eq "vercel_protection") {
      Write-Host "cause=Deployment Protection SSO (requete bloquee avant /api/ops/supabase-env)"
      Write-Host "fix=definir VERCEL_AUTOMATION_BYPASS_SECRET en local (Protection Bypass for Automation), sans desactiver la protection"
    }
    elseif ($label -match '^redirect_') {
      Write-Host "cause=redirection HTTP (souvent x-vercel-set-bypass-cookie); ce script utilise bypass header-only"
    }
    elseif (-not ($data -and $data.authProbe)) {
      if ($status -eq 401 -or $status -eq 403) {
        Write-Host "authProbe absent (edge/SSO ou deploy sans probe)"
      }
    }
    Write-Host ("RESULT=FAIL {0}" -f $label) -ForegroundColor Red
    exit 1
  }

  if (-not $data) {
    Write-Host "RESULT=FAIL invalid_json" -ForegroundColor Red
    exit 1
  }

  $summary = [ordered]@{
    httpStatus            = $status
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
  $msg = [string]$_.Exception.Message
  if ($msg -match "(?i)curl\.exe introuvable") {
    Write-Host "RESULT=FAIL curl_missing" -ForegroundColor Red
  }
  elseif ($msg -match "(?i)timed out|timeout") {
    Write-Host "RESULT=FAIL timeout" -ForegroundColor Red
  }
  elseif ($msg -match "(?i)SSL|TLS|certificate") {
    Write-Host "RESULT=FAIL tls_error" -ForegroundColor Red
  }
  elseif ($msg -match "(?i)name resolution|DNS|Could not resolve") {
    Write-Host "RESULT=FAIL dns_error" -ForegroundColor Red
  }
  else {
    Write-Host "RESULT=FAIL request_failed" -ForegroundColor Red
  }
  exit 1
}
finally {
  $secret = $null
  $bypass = $null
  Remove-Variable secret, bypass -ErrorAction SilentlyContinue
  [GC]::Collect()
}
