# Alo -> Android App Bundle. Existing release keys are never regenerated.
param(
  [Parameter(Mandatory=$true)][int]$VersionCode,
  [Parameter(Mandatory=$true)][string]$VersionName,
  [string]$WorkDir = "android-build",
  [string]$SigningKeyPath,
  [switch]$Unsigned
)

$ErrorActionPreference = "Stop"
Get-Command node, npx -ErrorAction Stop | Out-Null
if ($Unsigned -and $SigningKeyPath) {
  throw "Entweder -Unsigned oder einen bestehenden Upload-Schlüssel angeben."
}
if (-not $Unsigned -and (-not $SigningKeyPath -or -not (Test-Path -LiteralPath $SigningKeyPath -PathType Leaf))) {
  throw "Vorhandenen Alo-Upload-Schlüssel mit -SigningKeyPath angeben. Kein neuer Schlüssel wird erstellt."
}

$prepare = Join-Path $PSScriptRoot "prepare-android-twa.mjs"
$arguments = @("--work-dir", $WorkDir, "--version-code", "$VersionCode", "--version-name", $VersionName)
if ($Unsigned) {
  $arguments += "--unsigned"
} else {
  $SigningKeyPath = (Resolve-Path -LiteralPath $SigningKeyPath).Path
  $arguments += @("--key-path", $SigningKeyPath)
}
& node $prepare @arguments
if ($LASTEXITCODE -ne 0) { throw "Android-Manifest konnte nicht vorbereitet werden." }

function Invoke-Bubblewrap {
  & npx --yes --package="@bubblewrap/cli@1.28.1" bubblewrap @args
  if ($LASTEXITCODE -ne 0) { throw "Bubblewrap-Build fehlgeschlagen." }
}

Push-Location -LiteralPath $WorkDir
try {
  Invoke-Bubblewrap update --skipVersionUpgrade
  $started = [DateTime]::UtcNow
  if ($Unsigned) {
    Invoke-Bubblewrap build --skipSigning
    $artifact = "app/build/outputs/bundle/release/app-release.aab"
  } else {
    Invoke-Bubblewrap build
    $artifact = "app-release-bundle.aab"
  }
  if (-not (Test-Path -LiteralPath $artifact -PathType Leaf)) {
    throw "Android-Bundle fehlt nach dem Build."
  }
  $output = Get-Item -LiteralPath $artifact
  if ($output.Length -le 0 -or $output.LastWriteTimeUtc -lt $started.AddSeconds(-2)) {
    throw "Android-Bundle wurde nicht neu erzeugt."
  }
  if ($Unsigned) {
    Write-Host "Unsigniertes Bundle: $artifact. Vor Play-Upload signieren."
  } else {
    Write-Host "Signiertes Bundle: $artifact"
  }
} finally {
  Pop-Location
}
