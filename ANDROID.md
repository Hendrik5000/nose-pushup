# Alo als echte native Android-App (.aab)

Der native App-Port befindet sich in [`android-alo/`](android-alo/README.md).
Er verwendet ausschließlich native Android-Oberflächen, keine Trusted Web Activity
und keine eingebettete Website. Android-App und Alo-Webseite greifen auf dasselbe
bestehende Alo-Konto zu.

Die erste native Version **2026.12.31.1** (versionCode **20261232**) behält die
Paket-ID `app.lovable.nosypushup` und den bisherigen Upload-Schlüssel bei.
Dadurch bleibt ein späteres Update der App technisch möglich. Es gibt keine
vollständige Funktionsparität zur Web-Version: siehe native Projektübersicht.

## Native AAB erstellen

Voraussetzungen: vollständiges JDK, Android SDK 36 und vorhandener Alo-Upload-Schlüssel.
Der Gradle Wrapper verwendet die festgelegte Version 8.11.1 mit SHA-256-Prüfung.

```powershell
powershell -File scripts\build-aab.ps1 -VersionCode 20261232 -VersionName 2026.12.31.1 -SigningKeyPath "C:\Private\Alo-Upload-Key.p12"
```

Der Schlüssel bleibt privat; das Passwort wird lokal von jarsigner abgefragt.
Für einen unsignierten Prüfbuild `-Unsigned` verwenden. Der nächste Play-Upload
benötigt einen noch nicht verwendeten, höheren versionCode.

Manueller nativer Build:

```sh
bash scripts/test-native-android.sh
cd android-alo
./gradlew :app:bundleRelease :app:assembleDebug --no-daemon
```

- AAB: Play Console, vor Veröffentlichung zuerst interner Test.
- APK: lokaler Gerätetest.
- Google-Anmeldung öffnet nur den sicheren Systembrowser; PKCE gibt die Sitzung
  an die echte native App zurück. Die App rendert selbst sämtliche Oberflächen.
- Für den nativen Port sind weitere Geräte-/Login-/Funktionsprüfungen notwendig.

## Historischer TWA-Build

Die vorherige signierte TWA-Datei 2026.12.31 war eine Web-App-Hülle. Sie ist
**nicht** die gewünschte native Alo-App. Die alte Buildmethode ist ausdrücklich
nur noch über `scripts/build-twa-aab.ps1` erreichbar. Der Standard-Build erzeugt
stattdessen die native App.

Der verifizierte öffentliche Upload-Zertifikatsfingerabdruck in Digital Asset
Links bleibt für eigene signierte Tests erhalten. Google Play signiert
ausgelieferte Apps separat; nach einem tatsächlichen Play-Upload kann das
öffentliche App-Signing-Zertifikat ergänzt werden. Niemals einen privaten
Schlüssel oder ein Passwort in das Repository schreiben.
