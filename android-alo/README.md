# Alo Native Android

Dies ist die echte Android-App, **keine Trusted Web Activity, keine WebView und kein Website-Link**.
Die Web-App bleibt unverändert zugänglich. Die native App verwendet die bestehende Paket-ID
`app.lovable.nosypushup`, Version `2026.12.31.1`, VersionCode `20261232`, Android 7+, Ziel-SDK 36.

Erste native Version (noch keine vollständige Web-Parität):

- Native Navigation, dunkle Android-Oberflächen und Bildschirmtastatur.
- Google OAuth über den Systembrowser mit PKCE; Auth-Code nur über die exakte native Rückleitung.
  Android-Keystore schützt die Sitzung; keine Passwort- oder Provider-Key-Eingabe im Browser-WebView.
- Mira: Textdialog mit dem bereits im Alo-Konto gespeicherten Gemini-Key, stabiler authentifizierter
  Server-Endpunkt, nur Flash-Lite, kein Providerwechsel; der Verlauf ist zunächst sitzungslokal.
- Nexus: bestehende Direktchats, letzte 60 Nachrichten, bewusst ausgelöster Textversand mit stabiler
  Nachrichten-ID. Keine Gruppen, Anrufe, Anhänge oder Realtime im ersten Paket.
- Training: eigene Tageswerte, letzter Trainingsverlauf, lokaler Pausentimer ohne XP-Vergabe.
- Health: vorhandene eigene Messungen je Quelle, fehlende Werte werden nicht erfunden.
- Konto: eigenes Profil, lokale Abmeldung und Widerruf nur der aktuellen Sitzung.

Weitere Web-App-Funktionen (insbesondere Spiele, umfassender Marketplace, Trainingserfassung,
Health Connect, Push, Chat-Synchronisierung und Mira-Sprachmodus) sind separat zu portieren.
Der erste native Build ist keine Behauptung vollständiger Funktionsparität.

## Build

JDK 17 oder 21, Android SDK 36, Build-Tools 35.0.0 und Gradle 8.11.1.

```sh
bash scripts/test-native-android.sh
cd android-alo
gradle :app:assembleDebug :app:bundleRelease --no-daemon
```

Der Release-Build ist unsigniert. Signiere ihn lokal mit dem bestehenden Alo-Upload-Schlüssel,
nicht mit einem neuen Schlüssel. Keine privaten Schlüssel, Passwörter oder Server-Secrets in Git.
Google Play benötigt ggf. einen neuen, bislang nicht verwendeten versionCode.

## Google OAuth

Supabase Alo 2027: exakte Weiterleitung `app.lovable.nosypushup://auth/callback` ist für
die neue native App konfiguriert. Bestehende Web-Weiterleitungen bleiben erhalten.
Der Systembrowser öffnet nur den sicheren Google-Anmeldeprozess; nach der Anmeldung
führt PKCE zurück. Der native Code nutzt keine WebView, kein implizites Token im URI-Fragment.
Vollständiger Geräte-Login, tatsächlicher Mira-Kontingent-Aufruf und Zwei-Konten-Nexus-Test
müssen nach der Installation freiwillig auf echten Testgeräten erfolgen.
