#Requires -Version 5.1
<#
.SYNOPSIS
  Read OS clipboard for Stripe TEST price IDs (+ optional whsec) and add to Vercel Production.
  NEVER prints secret values. Price IDs are written to a local kinds+ids JSON (price_ are not sk/whsec).

.DESCRIPTION
  Expected clipboard content may include lines like:
    STRIPE_PRICE_PREMIUM=price_...
    STRIPE_PRICE_PRO=price_...
    STRIPE_PRICE_BUSINESS=price_...
    STRIPE_WEBHOOK_SECRET=whsec_...
  Also accepts unlabeled price_ lines in Premium/Pro/Business order if labels present nearby.
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$Repo = Split-Path -Parent $PSScriptRoot
$statusPath = Join-Path $env:USERPROFILE ".commercia-local-backups\soft-launch-stripe-vercel-status.json"
$outDir = Join-Path $env:USERPROFILE ".commercia-local-backups\soft-launch-stripe-provision"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function Write-Status([hashtable]$Obj) {
  $copy = @{}
  foreach ($k in $Obj.Keys) {
    if ($k -match '^(key|token|secret|jwt|password|plain|value|clipboard|whsec)') { continue }
    $copy[$k] = $Obj[$k]
  }
  $copy["updated_at_utc"] = (Get-Date).ToUniversalTime().ToString("o")
  ($copy | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $statusPath -Encoding utf8
}

function Invoke-NpxVercel {
  param([string[]]$ArgumentList, [string]$StdIn)
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = "npx.cmd"
  $psi.Arguments = (@("--yes", "vercel@latest") + $ArgumentList) -join " "
  $psi.WorkingDirectory = $Repo
  $psi.UseShellExecute = $false
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true
  $p = New-Object System.Diagnostics.Process
  $p.StartInfo = $psi
  [void]$p.Start()
  if ($null -ne $StdIn) {
    $p.StandardInput.Write($StdIn)
    if (-not $StdIn.EndsWith("`n")) { $p.StandardInput.WriteLine() }
    $p.StandardInput.Close()
  }
  $stdout = $p.StandardOutput.ReadToEnd()
  $stderr = $p.StandardError.ReadToEnd()
  $p.WaitForExit()
  return @{ ExitCode = $p.ExitCode; StdOut = $stdout; StdErr = $stderr }
}

function Get-ClipboardText {
  return [System.Windows.Forms.Clipboard]::GetText()
}

function Parse-StripeFromText([string]$Text) {
  $map = @{
    STRIPE_PRICE_PREMIUM = $null
    STRIPE_PRICE_PRO = $null
    STRIPE_PRICE_BUSINESS = $null
    STRIPE_WEBHOOK_SECRET = $null
  }
  if ([string]::IsNullOrWhiteSpace($Text)) { return $map }

  foreach ($line in ($Text -split "`r?`n")) {
    $l = $line.Trim()
    if ($l -match '(?i)STRIPE_PRICE_PREMIUM\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PREMIUM = $Matches[1]; continue }
    if ($l -match '(?i)STRIPE_PRICE_PRO\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PRO = $Matches[1]; continue }
    if ($l -match '(?i)STRIPE_PRICE_BUSINESS\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_BUSINESS = $Matches[1]; continue }
    if ($l -match '(?i)(?:STRIPE_WEBHOOK_SECRET|whsec)\s*[=:]\s*(whsec_[A-Za-z0-9]+)') { $map.STRIPE_WEBHOOK_SECRET = $Matches[1]; continue }
    if ($l -match '(?i)premium[^\n]{0,40}(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_PREMIUM) { $map.STRIPE_PRICE_PREMIUM = $Matches[1] }; continue }
    if ($l -match '(?i)\bpro\b[^\n]{0,40}(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_PRO) { $map.STRIPE_PRICE_PRO = $Matches[1] }; continue }
    if ($l -match '(?i)business[^\n]{0,40}(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_BUSINESS) { $map.STRIPE_PRICE_BUSINESS = $Matches[1] }; continue }
    if ($l -match '^(whsec_[A-Za-z0-9]+)$') { if (-not $map.STRIPE_WEBHOOK_SECRET) { $map.STRIPE_WEBHOOK_SECRET = $Matches[1] }; continue }
  }

  # Fallback: three distinct price_ tokens with nearby labels in full text
  if (-not $map.STRIPE_PRICE_PREMIUM -or -not $map.STRIPE_PRICE_PRO -or -not $map.STRIPE_PRICE_BUSINESS) {
    $prices = [regex]::Matches($Text, 'price_[A-Za-z0-9]+') | ForEach-Object { $_.Value } | Select-Object -Unique
    if ($prices.Count -ge 3 -and $Text -match '(?i)premium' -and $Text -match '(?i)\bpro\b' -and $Text -match '(?i)business') {
      # Prefer labeled extraction via broader multiline
      if ($Text -match '(?is)premium.{0,80}?(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PREMIUM = $Matches[1] }
      if ($Text -match '(?is)(?<!ium )\bpro\b.{0,80}?(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PRO = $Matches[1] }
      if ($Text -match '(?is)business.{0,80}?(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_BUSINESS = $Matches[1] }
    }
  }
  return $map
}

function Add-VercelProdEnv {
  param([string]$Name, [string]$Value, [switch]$Sensitive)
  # Remove existing Production value if present (best-effort; ignore failure)
  $rm = Invoke-NpxVercel -ArgumentList @("env", "rm", $Name, "production", "--yes")
  $args = @("env", "add", $Name, "production")
  if ($Sensitive) { $args += "--sensitive" }
  $add = Invoke-NpxVercel -ArgumentList $args -StdIn $Value
  return @{
    name = $Name
    exit = $add.ExitCode
    removed_exit = $rm.ExitCode
    ok = ($add.ExitCode -eq 0)
  }
}

# --- Activate Notepad with price title and copy ---
$np = Get-Process notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match 'price_' } | Select-Object -First 1
$copied = $false
if ($np) {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Focus {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@
  [void][Win32Focus]::ShowWindow($np.MainWindowHandle, 9)
  [void][Win32Focus]::SetForegroundWindow($np.MainWindowHandle)
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait("^a")
  Start-Sleep -Milliseconds 150
  [System.Windows.Forms.SendKeys]::SendWait("^c")
  Start-Sleep -Milliseconds 250
  $copied = $true
}

$text = Get-ClipboardText
$map = Parse-StripeFromText $text

$missingPrices = @()
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS")) {
  if (-not $map[$k]) { $missingPrices += $k }
}

if ($missingPrices.Count -gt 0) {
  Write-Status @{
    phase = "parse_failed"
    notepad_found = [bool]$np
    copied = $copied
    missing = $missingPrices
    clipboard_len = if ($text) { $text.Length } else { 0 }
    clipboard_has_price = [bool]($text -match 'price_')
    clipboard_has_whsec = [bool]($text -match 'whsec_')
  }
  Write-Output (Get-Content $statusPath -Raw)
  exit 2
}

# Persist price IDs only (safe)
$priceJson = @{
  STRIPE_PRICE_PREMIUM = $map.STRIPE_PRICE_PREMIUM
  STRIPE_PRICE_PRO = $map.STRIPE_PRICE_PRO
  STRIPE_PRICE_BUSINESS = $map.STRIPE_PRICE_BUSINESS
  source = "clipboard_notepad"
  mode = "test"
}
$pricePath = Join-Path $outDir "stripe-test-price-ids.json"
($priceJson | ConvertTo-Json) | Set-Content -LiteralPath $pricePath -Encoding utf8

$results = @()
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS")) {
  # Price IDs are identifiers — still use sensitive to match Preview practice / avoid env ls plaintext
  $results += ,(Add-VercelProdEnv -Name $k -Value $map[$k] -Sensitive)
}

$webhookResult = $null
if ($map.STRIPE_WEBHOOK_SECRET) {
  $webhookResult = Add-VercelProdEnv -Name "STRIPE_WEBHOOK_SECRET" -Value $map.STRIPE_WEBHOOK_SECRET -Sensitive
}

# Clear clipboard of secrets
[System.Windows.Forms.Clipboard]::SetText("")

# Verify names only
$ls = Invoke-NpxVercel -ArgumentList @("env", "ls", "production")
$present = @{}
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS", "STRIPE_WEBHOOK_SECRET")) {
  $present[$k] = [bool]($ls.StdOut -match [regex]::Escape($k))
}

Write-Status @{
  phase = "done"
  notepad_found = [bool]$np
  copied = $copied
  price_file = $pricePath
  add_results = $results
  webhook_added = if ($webhookResult) { $webhookResult.ok } else { $false }
  webhook_attempted = [bool]$webhookResult
  present_after = $present
  vercel_ls_exit = $ls.ExitCode
}

Write-Output (Get-Content $statusPath -Raw)
if ($present["STRIPE_PRICE_PREMIUM"] -and $present["STRIPE_PRICE_PRO"] -and $present["STRIPE_PRICE_BUSINESS"]) { exit 0 } else { exit 2 }
