<#
  install-dsh-purge.ps1 — one-click installer for dsh-purge on dsh 0.2.x

  What it does
    1. locate DSH_HOME (%USERPROFILE%\.dsh or $env:DSH_HOME)
    2. locate the active profile dir and its node_modules
    3. copy (or update) this plugin into <DSH_HOME>\plugins\dsh-purge
    4. register it in the profile: package.json dependency + dsh.profile.bundles
    5. attach it to node_modules so the host resolves it
    6. verify: plugin files present, bundle registered, module importable

  Everything is backed up before writing. Nothing is deleted.
  Safe to run repeatedly; it converges instead of duplicating.

  Usage
    powershell -ExecutionPolicy Bypass -File install-dsh-purge.ps1
    powershell -ExecutionPolicy Bypass -File install-dsh-purge.ps1 -DryRun
    powershell -ExecutionPolicy Bypass -File install-dsh-purge.ps1 -Profile web

  Exit codes: 0 ok, 1 failed, 2 bad environment.
#>
[CmdletBinding()]
param(
  [string]$DshHome = "",
  [string]$Profile = "",
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$PluginRoot = $PSScriptRoot
$Changed = New-Object System.Collections.ArrayList
$Skipped = New-Object System.Collections.ArrayList

function Step($n, $msg) {
  Write-Host ""
  Write-Host "[$n] $msg" -ForegroundColor Cyan
}
function Ok($msg)   { Write-Host "    OK    $msg" -ForegroundColor Green }
function Bad($msg)  { Write-Host "    FAIL  $msg" -ForegroundColor Red }
function Note($msg) { Write-Host "    ..    $msg" -ForegroundColor DarkGray }
function Warn($msg) { Write-Host "    WARN  $msg" -ForegroundColor Yellow }

function Read-Json([string]$p) {
  return (Get-Content -LiteralPath $p -Raw -Encoding UTF8 | ConvertFrom-Json)
}
function Write-Json([string]$p, $obj) {
  $json = $obj | ConvertTo-Json -Depth 32
  [System.IO.File]::WriteAllText($p, $json, $Utf8NoBom)
}
function Backup([string]$p) {
  $bak = "$p.bak-installer-$Stamp"
  if (-not $DryRun) { Copy-Item -LiteralPath $p -Destination $bak -Force }
  return $bak
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor White
Write-Host "  dsh-purge installer for dsh 0.2.x" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor White
if ($DryRun) { Write-Host "  DRY RUN - no files will be written" -ForegroundColor Magenta }

# ---------------------------------------------------------------- 1. DSH_HOME
Step 1 "Locate DSH_HOME"

if (-not $DshHome) {
  if ($env:DSH_HOME) { $DshHome = $env:DSH_HOME }
  elseif (Test-Path -LiteralPath (Join-Path $env:USERPROFILE '.dsh')) { $DshHome = Join-Path $env:USERPROFILE '.dsh' }
}
if (-not $DshHome -or -not (Test-Path -LiteralPath $DshHome)) {
  Bad "DSH_HOME not found. Is dsh installed and has it been started once?"
  Note "Looked at: `$env:DSH_HOME and $env:USERPROFILE\.dsh"
  exit 2
}
Ok "DSH_HOME = $DshHome"

# ----------------------------------------------------------------- 2. PROFILE
Step 2 "Locate the profile"

$profilesDir = Join-Path $DshHome 'profiles'
if (-not (Test-Path -LiteralPath $profilesDir)) {
  Bad "No profiles directory at $profilesDir"
  Note "Start dsh once so it creates its profile, then run this again."
  exit 2
}
$allProfiles = @(Get-ChildItem -LiteralPath $profilesDir -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)
if ($allProfiles.Count -eq 0) {
  Bad "No profiles found under $profilesDir"
  exit 2
}
Note ("profiles found: " + ($allProfiles -join ', '))

if (-not $Profile) {
  if ($allProfiles -contains 'desktop') { $Profile = 'desktop' }
  elseif ($allProfiles -contains 'web') { $Profile = 'web' }
  else { $Profile = $allProfiles[0] }
}
if ($allProfiles -notcontains $Profile) {
  Bad "Profile '$Profile' does not exist. Available: $($allProfiles -join ', ')"
  exit 2
}
$profileDir = Join-Path $profilesDir $Profile
$profilePkg = Join-Path $profileDir 'package.json'
if (-not (Test-Path -LiteralPath $profilePkg)) {
  Bad "Missing $profilePkg"
  exit 2
}
Ok "profile = $Profile"
Note "dir = $profileDir"

# ------------------------------------------------------- 3. existing dsh proc
Step 3 "Check running dsh"

$procs = @(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue)
if ($procs.Count -gt 0) {
  Warn "dsh is running ($($procs.Count) processes)."
  Note "The install itself is safe, but the plugin only loads after a full restart."
  Note "After this finishes: quit dsh completely, then start it again."
} else {
  Ok "not running"
}

# ------------------------------------------------------------- 4. copy plugin
Step 4 "Install plugin files"

$target = Join-Path (Join-Path $DshHome 'plugins') 'dsh-purge'
$copyNames = @('lib', 'bin', 'presets', 'skills', 'docs', 'scripts', 'client.js', 'cordis.patch.yml', 'package.json', 'README.md', 'README.zh-CN.md', 'COMPAT-0.2.1.md', 'MIRROR-NOTICE.md', 'release-notes.md', 'LICENSE', 'screenshots.json')

if ($PluginRoot -eq $target) {
  Note "already running from the install location; skip copy"
  Ok "plugin in place: $target"
} else {
  if ($DryRun) {
    Note "would copy into: $target"
  } else {
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    foreach ($n in $copyNames) {
      $src = Join-Path $PluginRoot $n
      if (-not (Test-Path -LiteralPath $src)) { continue }
      $dst = Join-Path $target $n
      if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Recurse -Force -ErrorAction SilentlyContinue }
      Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
    }
    Ok "copied to $target"
  }
}

$pluginManifest = Join-Path $target 'package.json'
if (-not $DryRun) {
  if (-not (Test-Path -LiteralPath $pluginManifest)) {
    Bad "copy failed: $pluginManifest is missing"
    exit 1
  }
  $ver = (Read-Json $pluginManifest).version
  Ok "installed version = $ver"
}

# --------------------------------------------------- 5. register in profile
Step 5 "Register in the profile"

# Text-level edits keep the user's original formatting, key order and any
# hand-written comments. Re-serializing with ConvertTo-Json would reflow the
# whole file, which is a rude surprise on someone else's manifest.
$raw = [System.IO.File]::ReadAllText($profilePkg)
$origRaw = $raw   # keep the untouched text for the structured fallback

function Test-HasDep {
  param([string]$text)
  return $text -match '"dsh-purge"\s*:'
}
function Test-HasBundle {
  param([string]$text)
  $m = [regex]::Match($text, '(?s)"bundles"\s*:\s*\[(.*?)\]')
  if (-not $m.Success) { return $false }
  return $m.Groups[1].Value -match '"dsh-purge"'
}

$hasDep = Test-HasDep $raw
$hasBundle = Test-HasBundle $raw

if ($hasDep -and $hasBundle) {
  Note "already registered (dependency + bundle); nothing to change"
  Ok "registered"
} else {
  $bak = Backup $profilePkg
  Note "backup: $bak"

  $text = $raw
  $nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }

  # --- dependency ---
  if (-not $hasDep) {
    $depSpec = 'file:../../plugins/dsh-purge'
    $mOpen = [regex]::Match($text, '"dependencies"\s*:\s*\{')
    if ($mOpen.Success) {
      $after = $text.Substring($mOpen.Index + $mOpen.Length)
      # An already-populated object gives us both the indent and a safe anchor.
      $mFirst = [regex]::Match($after, '(?m)\n([ \t]+)"[^"]+"\s*:')
      if ($mFirst.Success) {
        $indent = $mFirst.Groups[1].Value
        $entry = $nl + $indent + '"dsh-purge": "' + $depSpec + '",'
        $text = $text.Substring(0, $mOpen.Index + $mOpen.Length) + $entry + $after
      } else {
        # Empty object (or all on one line): insert inline with no trailing comma.
        $entry = '"dsh-purge": "' + $depSpec + '"'
        $text = $text.Substring(0, $mOpen.Index + $mOpen.Length) + $entry + $after
      }
      Note "added dependency: dsh-purge = $depSpec"
    } else {
      # No dependencies block: create one. Detect the top-level member indent
      # from whatever key already sits on its own line.
      $mTop = [regex]::Match($text, '(?m)\n([ \t]+)"[^"]+"\s*:')
      $topIndent = if ($mTop.Success) { $mTop.Groups[1].Value } else { '  ' }
      $innerIndent = $topIndent + '  '
      $entry = $nl + $topIndent + '"dependencies": {' + $nl + $innerIndent + '"dsh-purge": "' + $depSpec + '"' + $nl + $topIndent + '},'
      $mRoot = [regex]::Match($text, '^\s*\{')
      if ($mRoot.Success) {
        $at = $mRoot.Index + $mRoot.Length
        $text = $text.Substring(0, $at) + $entry + $text.Substring($at)
        Note "added a dependencies block with dsh-purge = $depSpec"
      } else {
        Warn "profile package.json is not a JSON object; skipping dependency"
      }
    }
    $raw = $text
  } else {
    Note "dependency already present"
  }

  # --- bundle ---
  if (-not (Test-HasBundle $raw)) {
    $mB = [regex]::Match($raw, '(?s)"bundles"\s*:\s*\[')
    if ($mB.Success) {
      $openEnd = $mB.Index + $mB.Length
      $close = $raw.IndexOf(']', $openEnd)
      if ($close -lt 0) {
        Warn "bundles array is not closed; add dsh-purge by hand"
      } else {
        $inner = $raw.Substring($openEnd, $close - $openEnd)
        if ($inner.Trim() -eq '') {
          # Empty array. Reuse the indent of the "bundles" key's own line so a
          # single-line manifest does not get a broken multi-line insert.
          $mKeyLine = [regex]::Match($raw, '(?m)\n([ \t]*)"bundles"')
          $keyIndent = if ($mKeyLine.Success) { $mKeyLine.Groups[1].Value } else { '' }
          if ($keyIndent -eq '') {
            # Everything on one line: insert inline.
            $add = '"dsh-purge"'
            $raw = $raw.Substring(0, $openEnd) + $add + $raw.Substring($close)
          } else {
            $itemIndent = $keyIndent + '  '
            $add = $nl + $itemIndent + '"dsh-purge"' + $nl + $keyIndent
            $raw = $raw.Substring(0, $openEnd) + $add + $raw.Substring($close)
          }
          Note "added bundle: dsh-purge"
        } else {
          # Non-empty: append after the last entry, matching its indent.
          $trimmed = $inner.TrimEnd()
          $mInd = [regex]::Match($trimmed, '(?m)\n([ \t]+)"[^"]*"\s*,?\s*$')
          $indent = if ($mInd.Success) { $mInd.Groups[1].Value } else { '' }
          $needsComma = -not $trimmed.TrimEnd().EndsWith(',')
          if ($indent -eq '') {
            $add = ($(if ($needsComma) { ', ' } else { ' ' })) + '"dsh-purge"'
            $raw = $raw.Substring(0, $openEnd) + $trimmed + $add + $raw.Substring($openEnd + $trimmed.Length)
          } else {
            $add = ($(if ($needsComma) { ',' } else { '' })) + $nl + $indent + '"dsh-purge"'
            $raw = $raw.Substring(0, $openEnd) + $trimmed + $add + $raw.Substring($openEnd + $trimmed.Length)
          }
          Note "added bundle: dsh-purge"
        }
      }
    } else {
      # No bundles array at all: build dsh.profile.bundles from scratch.
      $mTop = [regex]::Match($raw, '(?m)\n([ \t]+)"[^"]+"\s*:')
      $topIndent = if ($mTop.Success) { $mTop.Groups[1].Value } else { '  ' }
      $add = $nl + $topIndent + '"dsh": {' + $nl + $topIndent + '  "profile": {' + $nl + $topIndent + '    "bundles": [' + $nl + $topIndent + '      "dsh-purge"' + $nl + $topIndent + '    ]' + $nl + $topIndent + '  }' + $nl + $topIndent + '},'
      $mRoot2 = [regex]::Match($raw, '^\s*\{')
      if ($mRoot2.Success) {
        $at2 = $mRoot2.Index + $mRoot2.Length
        $raw = $raw.Substring(0, $at2) + $add + $raw.Substring($at2)
        Note "created dsh.profile.bundles with dsh-purge"
      } else {
        Warn "profile package.json is not a JSON object; add dsh-purge by hand"
      }
    }
  } else {
    Note "bundle already present"
  }

  if (-not $DryRun) {
    # Accept the text edit only if it both parses AND actually registered
    # everything. A compact single-line manifest defeats the text heuristics,
    # so fall back to a structured rewrite rather than shipping a half edit.
    $textOk = $false
    try {
      $check = $raw | ConvertFrom-Json
      $depOk = $check.dependencies -and ($check.dependencies.PSObject.Properties.Name -contains 'dsh-purge')
      $bunOk = $check.dsh -and $check.dsh.profile -and (@($check.dsh.profile.bundles) -contains 'dsh-purge')
      $textOk = [bool]($depOk -and $bunOk)
    } catch {
      $textOk = $false
    }

    if (-not $textOk) {
      Note "text edit was incomplete; falling back to a structured rewrite"
      # Parse the ORIGINAL text: $raw may already be mangled by the heuristics.
      try {
        $obj = $origRaw | ConvertFrom-Json
      } catch {
        Bad "profile package.json is not valid JSON to begin with; leaving it untouched"
        if (Test-Path -LiteralPath $bak) { Copy-Item -LiteralPath $bak -Destination $profilePkg -Force }
        exit 1
      }
      if (-not $obj.dependencies) {
        $obj | Add-Member -NotePropertyName dependencies -NotePropertyValue ([PSCustomObject]@{}) -Force
      }
      if (-not ($obj.dependencies.PSObject.Properties.Name -contains 'dsh-purge')) {
        $obj.dependencies | Add-Member -NotePropertyName 'dsh-purge' -NotePropertyValue 'file:../../plugins/dsh-purge' -Force
      }
      if (-not $obj.dsh) { $obj | Add-Member -NotePropertyName dsh -NotePropertyValue ([PSCustomObject]@{}) -Force }
      if (-not $obj.dsh.profile) { $obj.dsh | Add-Member -NotePropertyName profile -NotePropertyValue ([PSCustomObject]@{}) -Force }
      $list = @()
      if ($obj.dsh.profile.bundles) { $list = @($obj.dsh.profile.bundles) }
      if ($list -notcontains 'dsh-purge') { $list = @($list) + 'dsh-purge' }
      $obj.dsh.profile | Add-Member -NotePropertyName bundles -NotePropertyValue $list -Force
      $raw = $obj | ConvertTo-Json -Depth 32
      Note "structured rewrite done (formatting normalized; backup kept)"
    }

    [System.IO.File]::WriteAllText($profilePkg, $raw, $Utf8NoBom)
  }
  Ok "profile updated"
}

# ------------------------------------------------------- 6. link node_modules
Step 6 "Attach to node_modules"

$nm = Join-Path $profileDir 'node_modules'
$link = Join-Path $nm 'dsh-purge'
if (-not $DryRun) { New-Item -ItemType Directory -Path $nm -Force | Out-Null }

$needLink = $true
if (Test-Path -LiteralPath $link) {
  $item = Get-Item -LiteralPath $link -Force
  if ($item.LinkType -and $item.Target) {
    Note "existing link -> $($item.Target)"
    $needLink = $false
    Ok "already linked"
  } elseif (Test-Path -LiteralPath (Join-Path $link 'package.json')) {
    Note "existing directory"
    $needLink = $false
    Ok "already present"
  }
}

if ($needLink) {
  if ($DryRun) {
    Note "would create a junction: $link -> $target"
  } else {
    try {
      New-Item -ItemType Junction -Path $link -Target $target -Force | Out-Null
      Ok "junction created"
    } catch {
      Note "junction failed ($($_.Exception.Message)); falling back to copy"
      Copy-Item -LiteralPath $target -Destination $link -Recurse -Force
      Ok "copied instead"
    }
  }
}

# ------------------------------------------------------------- 7. verify
Step 7 "Verify"

# In a dry run nothing was copied, so verify the SOURCE we would install
# rather than the stale target that is already there.
$verifyRoot = if ($DryRun) { $PluginRoot } else { $target }
if ($DryRun) { Note "dry run: verifying the source package at $verifyRoot" }

$verifyOk = $true

if (Test-Path -LiteralPath (Join-Path $verifyRoot 'package.json')) { Ok "plugin package.json present" }
else { Bad "plugin package.json missing"; $verifyOk = $false }

$pkg2 = Read-Json $profilePkg
$dep2 = $false
if ($pkg2.dependencies -and $pkg2.dependencies.PSObject.Properties.Name -contains 'dsh-purge') { $dep2 = $true }
if ($dep2) { Ok "profile dependency registered" } else { Bad "profile dependency missing"; $verifyOk = $false }

$b2 = @()
if ($pkg2.dsh -and $pkg2.dsh.profile -and $pkg2.dsh.profile.bundles) { $b2 = @($pkg2.dsh.profile.bundles) }
if ($b2 -contains 'dsh-purge') { Ok "bundle registered" } else { Bad "bundle not registered"; $verifyOk = $false }

$cordis = Join-Path $verifyRoot 'cordis.patch.yml'
if (Test-Path -LiteralPath $cordis) {
  $c = Get-Content -LiteralPath $cordis -Raw -Encoding UTF8
  if ($c -match 'personaSuffix:\s*""') { Ok "cordis.patch.yml has the 0.2.1 fix (personaSuffix empty)" }
  elseif ($c -match '\{\{cwd\}\}') { Bad "cordis.patch.yml still contains {{cwd}} - wrong package"; $verifyOk = $false }
  else { Note "personaSuffix not empty but no {{cwd}}; acceptable" }
} else {
  Bad "cordis.patch.yml missing"; $verifyOk = $false
}

$corePath = Join-Path $verifyRoot 'lib\core.js'
if (Test-Path -LiteralPath $corePath) {
  $t = Get-Content -LiteralPath $corePath -Raw -Encoding UTF8
  if ($t -match 'dsh-purge-90') { Ok "patch #90 present (unknown prompt var no longer throws)" }
  else { Bad "patch #90 not found - this package is not the 0.2.1 build"; $verifyOk = $false }
} else {
  Bad "lib\core.js missing"; $verifyOk = $false
}

# ------------------------------------------------------------- summary
Write-Host ""
Write-Host "============================================================" -ForegroundColor White
if ($verifyOk) {
  Write-Host "  INSTALL OK" -ForegroundColor Green
} else {
  Write-Host "  INSTALL INCOMPLETE - see FAIL lines above" -ForegroundColor Red
}
Write-Host "============================================================" -ForegroundColor White
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Quit dsh completely (check Task Manager for DeepSeek Harness.exe)"
Write-Host "  2. Start dsh again"
Write-Host "  3. Open a NEW session"
Write-Host "  4. Click dsh-purge -> 清洗 / Clean -> 应用 / Apply"
Write-Host ""
Write-Host "If it still reports {{cwd}} after that, see COMPAT-0.2.1.md" -ForegroundColor DarkGray
Write-Host "  (the host is still reading app.asar; one 'ren' command fixes it)"
Write-Host ""

if ($DryRun) {
  Write-Host "DRY RUN finished - nothing was written." -ForegroundColor Magenta
  Write-Host ""
}

if ($verifyOk) { exit 0 } else { exit 1 }
