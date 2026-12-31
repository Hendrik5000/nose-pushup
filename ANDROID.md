# Alo als Android-App (.aab) bauen

Alo ist eine PWA, die als **Trusted Web Activity (TWA)** verpackt wird. Google
Bubblewrap erzeugt daraus ein Android App Bundle für die Play Console. Die App
lädt die aktuelle Website; die Web-Funktionen und persönlichen Kontodaten
werden nicht in die AAB kopiert. Ein neuer Android-Build ist vor allem für
Änderungen an App-Icon, Manifest, Android-Shell und Versionsnummer erforderlich.

## Erster geprüfter Release

- App: Alo — All in one
- Live-Domain: https://alo-web.lovable.app
- Stabile Paket-ID: `app.lovable.nosypushup` (nicht ändern, auch wenn der alte Name darin vorkommt)
- Version: `2026.12.31`, versionCode `20261231`
- minSdk 24 (Android 7), targetSdk 36
- Bubblewrap 1.28.1, Gradle 8.11.1, JDK 21, Android SDK 36
- Kompilierung, Bundletool-Validierung und Upload-Signatur geprüft; Play-Console-Upload und echter Gerätetest noch offen.

## Nächsten Release unter Windows erstellen

Benötigt werden Node.js LTS, eine vollständige JDK-Installation mit `javac`,
Android SDK 36 und der **bereits vorhandene** Upload-Schlüssel (PKCS12-Datei).
Bubblewrap führt bei fehlender lokaler Konfiguration durch das JDK-/SDK-Setup.

Beispiel für einen _späteren_, bisher nicht verwendeten versionCode:

```powershell
powershell -File scripts\build-aab.ps1 -VersionCode 20270101 -VersionName 2027.1.1 -SigningKeyPath "C:\Private\Alo-Upload-Key.p12"
```

Das Skript verwendet eine feste Bubblewrap-Version, die aktuelle Alo-Vorlage,
die PWA-Icons und die ersten vier Standard-Shortcuts aus dem Repo-Manifest.
Es weigert sich, bei einem fehlenden Schlüssel einen neuen zu erzeugen.
Das Passwort wird von Bubblewrap lokal abgefragt. Es wird nicht im Repository,
in der Kommandozeile, in Notion oder im Browser gespeichert. Für einen
unsignierten Prüfbuild ausdrücklich `-Unsigned` verwenden; er ist nicht für
Play-Upload geeignet. Nicht denselben versionCode für eine neue Veröffentlichung
verwenden; bei einem fehlgeschlagenen lokalen Build ist ein identischer Retry erlaubt.

## Manueller Weg (Linux/macOS oder vorhandenes Android-Projekt)

```sh
node scripts/prepare-android-twa.mjs --work-dir android-build --version-code 20270101 --version-name 2027.1.1 --key-path /secure/Alo-Upload-Key.p12
cd android-build
npx --yes --package=@bubblewrap/cli@1.28.1 bubblewrap update --skipVersionUpgrade
npx --yes --package=@bubblewrap/cli@1.28.1 bubblewrap build
```

Die Konfigurationsdatei wird nur in einem separaten, leeren oder bereits als
Alo-Build erkannten Arbeitsverzeichnis geschrieben. Abweichende App-Identität
oder rückläufige Versionsnummern werden abgelehnt. Kein automatischer Upload,
keine Veröffentlichung über Play Console. Erst prüfen, dann manuell hochladen.

## Signatur und Digital Asset Links

Der neue private Upload-Schlüssel wurde für den ersten Release erstellt und
separat verschlüsselt an den Eigentümer übergeben. Er darf nicht im Repository
oder in der App liegen. **Denselben Upload-Schlüssel für Updates verwenden.**
Der öffentliche Upload-Zertifikatsfingerabdruck wurde aus der erfolgreich
signierten AAB verifiziert; er ist in der aktuellen Asset-Links-Konfiguration
für diese Paket-ID hinterlegt.

Google Play signiert ausgelieferte APKs mit einem eigenen App-Signing-Zertifikat.
Nach der Einrichtung von Play App Signing den öffentlichen SHA-256-Fingerabdruck
unter **Play Console → App-Integrität → App-Signaturschlüssel** prüfen und erst
anschließend in `src/routes/[.well-known]/assetlinks[.]json.ts` ergänzen.
Keinen privaten Schlüssel oder Passwort eintragen. Bis dieser öffentliche
Fingerabdruck live verifiziert ist, kann Play-Alo mit Browser-Adressleiste starten.

```sh
curl https://alo-web.lovable.app/.well-known/assetlinks.json
java -jar bundletool.jar validate --bundle=app-release-bundle.aab
jarsigner -verify app-release-bundle.aab
```

- `.aab` → Play Console, vorzugsweise zuerst interner Test.
- `.apk` → direktes Testen auf einem Android-Gerät. Eine AAB ist nicht direkt installierbar.
- Play-Upload und Freigabe durch Google sind getrennt von einem erfolgreichen lokalen Build.

## Benachrichtigungen und Health Connect

Die Android-Hülle unterstützt Web-Push-Delegation; Alo muss Cloud Push und
Android die Benachrichtigungsberechtigung tatsächlich erlauben. Die reale
Zustellung bei geschlossener App muss auf einem Gerät getestet werden.
Health Connect benötigt eine native, datenschutzgerechte Bridge; die TWA allein
stellt keinen nativen Health-Connect-Datentransfer bereit. Bestehende manuelle
und Browser-Workflows bleiben unverändert.
