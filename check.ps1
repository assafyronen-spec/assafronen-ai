# Pre-deploy checks for the personal site. Exit 0 = safe to deploy.
# Run: powershell -ExecutionPolicy Bypass -File site/check.ps1
$ErrorActionPreference = 'Stop'
$site = Split-Path -Parent $MyInvocation.MyCommand.Path
$failures = @()

# 1. Leak words: nothing may state or imply a departure.
$leakWords = @('former', 'stepped down', 'step down', 'resign', 'garden leave', 'next chapter', 'left hellofresh', 'leaving')
# 2. The only permitted HelloFresh text is the verbatim title line (and the employer name in structured data).
$titleLine = 'CEO of HelloFresh NA, president of HFG, and Management Board Member'
$allowedHelloFresh = @($titleLine, '"name": "HelloFresh SE"')

$htmlFiles = Get-ChildItem -Path $site -Recurse -Filter *.html
foreach ($f in $htmlFiles) {
  $lines = @(Get-Content -LiteralPath $f.FullName)
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    foreach ($w in $leakWords) {
      if ($line -match [regex]::Escape($w)) {
        $failures += "LEAK WORD '$w' in $($f.FullName):$($i+1)"
      }
    }
    # URLs may contain the word in their path; only visible text is checked.
    $visible = [regex]::Replace($line, '(href|src|content)="[^"]*"', '')
    $visible = [regex]::Replace($visible, '"url": *"[^"]*"', '')
    $visible = [regex]::Replace($visible, '"https?://[^"]*"', '')
    if ($visible -match 'hellofresh') {
      $ok = $false
      foreach ($a in $allowedHelloFresh) { if ($line.Contains($a)) { $ok = $true } }
      if (-not $ok) { $failures += "HELLOFRESH outside the title line in $($f.FullName):$($i+1)" }
    }
  }
}

# 3. Every JSON-LD block must parse; the home page Person must carry the required fields.
foreach ($f in $htmlFiles) {
  $raw = Get-Content -LiteralPath $f.FullName -Raw
  $blocks = [regex]::Matches($raw, '<script type="application/ld\+json">(.*?)</script>', 'Singleline')
  foreach ($b in $blocks) {
    try { $json = $b.Groups[1].Value | ConvertFrom-Json } catch { $failures += "JSON-LD does not parse in $($f.FullName)"; continue }
    if ($f.Name -eq 'index.html' -and $f.DirectoryName -eq $site) {
      if ($json.'@type' -ne 'Person') { $failures += "home JSON-LD @type is not Person" }
      foreach ($k in @('name', 'jobTitle', 'url', 'alternateName')) {
        if (-not $json.$k) { $failures += "home JSON-LD lacks $k" }
      }
      if (-not $json.sameAs -or $json.sameAs.Count -lt 3) { $failures += "home JSON-LD sameAs has fewer than 3 entries" }
      if ($json.jobTitle -ne $titleLine) { $failures += "home JSON-LD jobTitle is not the verbatim title line" }
    }
  }
  if ($f.Name -eq 'index.html' -and $f.DirectoryName -eq $site -and $blocks.Count -eq 0) { $failures += "home page has no JSON-LD" }
}

# 4. Internal links and local assets must resolve to files.
foreach ($f in $htmlFiles) {
  $raw = Get-Content -LiteralPath $f.FullName -Raw
  $refs = [regex]::Matches($raw, '(?:href|src)="(/[^"#?]*)"')
  foreach ($r in $refs) {
    $p = $r.Groups[1].Value
    $target = Join-Path $site ($p.TrimStart('/') -replace '/', '\')
    if ($p.EndsWith('/')) { $target = Join-Path $target 'index.html' }
    # Cloudflare serves name.html at /name (html_handling auto-trailing-slash), so an extension-less path may resolve to name.html.
    if (-not (Test-Path -LiteralPath $target) -and -not (Test-Path -LiteralPath ($target + ".html"))) { $failures += "BROKEN LINK $p in $($f.FullName)" }
  }
}

# 5. CNAME must exist and hold a real domain before deploy.
$cname = Join-Path $site 'CNAME'
if (-not (Test-Path -LiteralPath $cname)) { $failures += "CNAME missing: domain not chosen yet" }
elseif ((Get-Content -LiteralPath $cname -Raw).Trim() -notmatch '^[a-z0-9-]+(\.[a-z0-9-]+)+$') { $failures += "CNAME does not hold a domain" }

if ($failures.Count -gt 0) {
  $failures | ForEach-Object { Write-Output "FAIL $_" }
  Write-Output "$($failures.Count) problem(s). Do not deploy."
  exit 1
}
Write-Output "OK: $($htmlFiles.Count) pages checked. Safe to deploy."
exit 0
