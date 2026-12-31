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
  if ($Unsigned) {
    Invoke-Bubblewrap build --skipSigning
    Write-Host "Unsigniertes Bundle: vor Play-Upload mit dem vorhandenen Schlüssel signieren."
  } else {
    Invoke-Bubblewrap build
    Write-Host "Signiertes Bundle: app-release-bundle.aab"
  }
} finally {
  Pop-Location
}
