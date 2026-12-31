# Build the genuine native Alo Android app. The legacy TWA is build-twa-aab.ps1.
param(
  [Parameter(Mandatory=$true)][int]$VersionCode,
  [Parameter(Mandatory=$true)][string]$VersionName,
  [string]$SigningKeyPath,
  [switch]$Unsigned
)
$ErrorActionPreference = "Stop"
if ($VersionCode -lt 20261232 -or $VersionCode -gt 2100000000 -or $VersionName -notmatch '^\d{1,4}(\.\d{1,4}){1,3}$') {
  throw "Gültige, explizite Android-Version ab 20261232 angeben."
}
if ($Unsigned -and $SigningKeyPath) { throw "Entweder -Unsigned oder bestehender Schlüssel." }
if (-not $Unsigned -and (-not $SigningKeyPath -or -not (Test-Path -LiteralPath $SigningKeyPath -PathType Leaf))) {
  throw "Vorhandenen Alo-Upload-Schlüssel angeben. Kein neuer Schlüssel wird erstellt."
}
if (-not $Unsigned) {
  $SigningKeyPath = (Resolve-Path -LiteralPath $SigningKeyPath).Path
  Get-Command jarsigner -ErrorAction Stop | Out-Null
}
$project = Join-Path $PSScriptRoot "..\android-alo"
Push-Location -LiteralPath $project
try {
  & .\gradlew.bat ":app:bundleRelease" "-PaloVersionCode=$VersionCode" "-PaloVersionName=$VersionName" --no-daemon
  if ($LASTEXITCODE -ne 0) { throw "Native Android-Build fehlgeschlagen." }
  $unsignedBundle = "app/build/outputs/bundle/release/app-release.aab"
  if (-not (Test-Path -LiteralPath $unsignedBundle -PathType Leaf) -or (Get-Item $unsignedBundle).Length -le 0) {
    throw "Android-Bundle fehlt."
  }
  if ($Unsigned) { Write-Host "Unsigniertes natives Bundle: $unsignedBundle"; return }
  $signedBundle = "app/build/outputs/bundle/release/Alo-Native-$VersionName.aab"
  if (Test-Path -LiteralPath $signedBundle) { throw "Signiertes Bundle existiert bereits. Sichere es zuerst außerhalb des Build-Ordners." }
  & jarsigner -keystore $SigningKeyPath -storetype PKCS12 -digestalg SHA-256 -sigalg SHA256withRSA -signedjar $signedBundle $unsignedBundle alo-upload
  if ($LASTEXITCODE -ne 0) { throw "Upload-Signatur fehlgeschlagen." }
  & jarsigner -verify $signedBundle
  if ($LASTEXITCODE -ne 0) { throw "Upload-Signatur nicht bestätigt." }
  Write-Host "Signiertes natives Alo-Bundle: $signedBundle"
} finally { Pop-Location }
