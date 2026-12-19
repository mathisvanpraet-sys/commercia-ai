#Requires -Version 5.1
<#
  Read Stripe TEST price IDs from an open Notepad window (title contains price_),
  add them to Vercel Production. Never prints secrets/values to stdout beyond status JSON
  that only includes price_ ids (public-shaped identifiers) and booleans.
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

$Repo = Split-Path -Parent $PSScriptRoot
$statusPath = Join-Path $env:USERPROFILE ".commercia-local-backups\soft-launch-stripe-vercel-status.json"
$outDir = Join-Path $env:USERPROFILE ".commercia-local-backups\soft-launch-stripe-provision"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function Write-Status([hashtable]$Obj) {
  $copy = @{}
  foreach ($k in $Obj.Keys) {
    if ($k -match '^(key|token|secret|jwt|password|plain|value|clipboard|whsec|raw)') { continue }
    $copy[$k] = $Obj[$k]
  }
  $copy["updated_at_utc"] = (Get-Date).ToUniversalTime().ToString("o")
  ($copy | ConvertTo-Json -Depth 8) | Set-Content -LiteralPath $statusPath -Encoding utf8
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

function Get-NotepadText {
  $np = Get-Process notepad -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowTitle -match 'price_|Stripe|STRIPE' } |
    Select-Object -First 1
  if (-not $np) {
    $np = Get-Process notepad -ErrorAction SilentlyContinue | Select-Object -First 1
  }
  if (-not $np) { return @{ ok = $false; reason = "no_notepad"; text = "" } }

  $root = [System.Windows.Automation.AutomationElement]::FromHandle($np.MainWindowHandle)
  if (-not $root) { return @{ ok = $false; reason = "no_automation_root"; text = ""; title = $np.MainWindowTitle } }

  $editCond = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::Document
  )
  $edit = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $editCond)
  if (-not $edit) {
    $editCond2 = New-Object System.Windows.Automation.PropertyCondition(
      [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
      [System.Windows.Automation.ControlType]::Edit
    )
    $edit = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $editCond2)
  }
  if (-not $edit) { return @{ ok = $false; reason = "no_edit_control"; text = ""; title = $np.MainWindowTitle } }

  $vp = $edit.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)
  if ($vp) {
    $text = $vp.DocumentRange.GetText(-1)
    return @{ ok = $true; text = $text; title = $np.MainWindowTitle; len = $text.Length }
  }
  $vp2 = $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
  if ($vp2) {
    $text = $vp2.Current.Value
    return @{ ok = $true; text = $text; title = $np.MainWindowTitle; len = $text.Length }
  }
  return @{ ok = $false; reason = "no_text_pattern"; text = ""; title = $np.MainWindowTitle }
}

function Parse-Map([string]$Text) {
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
    if ($l -match '(?i)(?:STRIPE_WEBHOOK_SECRET)\s*[=:]\s*(whsec_[A-Za-z0-9]+)') { $map.STRIPE_WEBHOOK_SECRET = $Matches[1]; continue }
    if ($l -match '(?i)^\s*premium\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PREMIUM = $Matches[1]; continue }
    if ($l -match '(?i)^\s*pro\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_PRO = $Matches[1]; continue }
    if ($l -match '(?i)^\s*business\s*[=:]\s*(price_[A-Za-z0-9]+)') { $map.STRIPE_PRICE_BUSINESS = $Matches[1]; continue }
  }

  if ($Text -match '(?is)premium.{0,120}?(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_PREMIUM) { $map.STRIPE_PRICE_PREMIUM = $Matches[1] } }
  if ($Text -match '(?is)(?<!ium\s)\bpro\b.{0,120}?(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_PRO) { $map.STRIPE_PRICE_PRO = $Matches[1] } }
  if ($Text -match '(?is)business.{0,120}?(price_[A-Za-z0-9]+)') { if (-not $map.STRIPE_PRICE_BUSINESS) { $map.STRIPE_PRICE_BUSINESS = $Matches[1] } }
  if ($Text -match '(whsec_[A-Za-z0-9]+)') { if (-not $map.STRIPE_WEBHOOK_SECRET) { $map.STRIPE_WEBHOOK_SECRET = $Matches[1] } }

  return $map
}

function Add-Env([string]$Name, [string]$Value) {
  [void](Invoke-NpxVercel -ArgumentList @("env", "rm", $Name, "production", "--yes"))
  $add = Invoke-NpxVercel -ArgumentList @("env", "add", $Name, "production", "--sensitive") -StdIn $Value
  return @{ name = $Name; ok = ($add.ExitCode -eq 0); exit = $add.ExitCode }
}

$read = Get-NotepadText
if (-not $read.ok) {
  Write-Status @{ phase = "read_failed"; reason = $read.reason; title = $read.title }
  Get-Content $statusPath -Raw
  exit 2
}

$map = Parse-Map $read.text
$missing = @()
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS")) {
  if (-not $map[$k]) { $missing += $k }
}

$priceCount = ([regex]::Matches($read.text, 'price_[A-Za-z0-9]+')).Count
$hasWhsec = [bool]($read.text -match 'whsec_')
$hasSkTest = [bool]($read.text -match 'sk_test_')

if ($missing.Count -gt 0) {
  Write-Status @{
    phase = "parse_failed"
    title = $read.title
    text_len = $read.len
    price_token_count = $priceCount
    has_whsec = $hasWhsec
    has_sk_test = $hasSkTest
    missing = $missing
  }
  Get-Content $statusPath -Raw
  exit 2
}

$pricePath = Join-Path $outDir "stripe-test-price-ids.json"
@{
  STRIPE_PRICE_PREMIUM = $map.STRIPE_PRICE_PREMIUM
  STRIPE_PRICE_PRO = $map.STRIPE_PRICE_PRO
  STRIPE_PRICE_BUSINESS = $map.STRIPE_PRICE_BUSINESS
  source = "notepad_uia"
  mode = "test"
} | ConvertTo-Json | Set-Content $pricePath -Encoding utf8

$adds = @()
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS")) {
  $adds += ,(Add-Env -Name $k -Value $map[$k])
}
$webhookOk = $false
$webhookAttempted = $false
if ($map.STRIPE_WEBHOOK_SECRET) {
  $webhookAttempted = $true
  $w = Add-Env -Name "STRIPE_WEBHOOK_SECRET" -Value $map.STRIPE_WEBHOOK_SECRET
  $webhookOk = $w.ok
}

$ls = Invoke-NpxVercel -ArgumentList @("env", "ls", "production")
$present = @{}
foreach ($k in @("STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO", "STRIPE_PRICE_BUSINESS", "STRIPE_WEBHOOK_SECRET")) {
  $present[$k] = [bool]($ls.StdOut -match [regex]::Escape($k))
}

Write-Status @{
  phase = "done"
  title = $read.title
  text_len = $read.len
  price_file = $pricePath
  price_ids = @{
    STRIPE_PRICE_PREMIUM = $map.STRIPE_PRICE_PREMIUM
    STRIPE_PRICE_PRO = $map.STRIPE_PRICE_PRO
    STRIPE_PRICE_BUSINESS = $map.STRIPE_PRICE_BUSINESS
  }
  add_results = $adds
  webhook_attempted = $webhookAttempted
  webhook_added = $webhookOk
  present_after = $present
}

Get-Content $statusPath -Raw
if ($present.STRIPE_PRICE_PREMIUM -and $present.STRIPE_PRICE_PRO -and $present.STRIPE_PRICE_BUSINESS) { exit 0 } else { exit 2 }
