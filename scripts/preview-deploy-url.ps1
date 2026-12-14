# Shared URL gate for Preview diagnostic scripts.
# Must stay aligned with lib/ops/preview-deploy-url.ts

$script:ExpectedPreviewDeployHost = "commercia-ai-git-stripe-test-mathisvanpraet-6611.vercel.app"
$script:ForbiddenProdSupabaseHost = "syptbvgoahwbhxqotmdr.supabase.co"

function Test-AllowedPreviewDeployUrl {
  param([Parameter(Mandatory = $false)][string]$Raw)

  $trimmed = if ($null -eq $Raw) { "" } else { $Raw.Trim() }
  if ($trimmed.Length -eq 0) {
    return @{ Ok = $false; Reason = "empty"; Origin = $null }
  }

  $lower = $trimmed.ToLowerInvariant()
  if ($lower.Contains($script:ForbiddenProdSupabaseHost)) {
    return @{ Ok = $false; Reason = "prod_supabase_forbidden"; Origin = $null }
  }

  try {
    $uri = [Uri]$trimmed
  }
  catch {
    return @{ Ok = $false; Reason = "malformed"; Origin = $null }
  }

  if ($uri.Scheme -ne "https") {
    return @{ Ok = $false; Reason = "not_https"; Origin = $null }
  }
  if ($uri.UserInfo -and $uri.UserInfo.Length -gt 0) {
    return @{ Ok = $false; Reason = "malformed"; Origin = $null }
  }
  if ($uri.Host.ToLowerInvariant() -ne $script:ExpectedPreviewDeployHost) {
    return @{ Ok = $false; Reason = "host_mismatch"; Origin = $null }
  }

  $origin = ("https://{0}" -f $uri.Host).TrimEnd("/")
  return @{ Ok = $true; Reason = $null; Origin = $origin }
}
