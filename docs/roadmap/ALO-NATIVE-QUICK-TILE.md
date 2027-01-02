# Native Android: Mira in den Schnelleinstellungen

Echte Android-Kachel „Mira öffnen“ für das manuelle Hinzufügen über die
Bearbeitung der System-Schnelleinstellungen. Keine Web-Verlinkung, kein
automatisches Anheften und keine zustandslose Behauptung, Mira sei bereits
aktiv. Der Service ist ausschließlich über die systemseitige
`BIND_QUICK_SETTINGS_TILE`-Berechtigung bindbar. Er verwendet keine
privaten Inhalte, kein Mikrofon, keinen Anbieter und kein Hintergrundpolling.
Auf gesperrtem Gerät wird zuerst die reguläre Systementsperrung verlangt;
ein Abbruch löst die Aktion nicht aus.

Der einzige feste interne Mira-Shortcut öffnet die eigene MainActivity über
Android 14+ mit unveränderlichem, explizitem PendingIntent bzw. über den
älteren offiziell unterstützten Aufruf. Der bereits geprüfte Konto-,
Auftrags- und Entwurfsschutz der nativen Navigation bleibt erhalten.
Für Kachel und Android-Launcher-Mira-Schnellzugriff wird die vorhandene
offizielle MiraMark-Form aus `Art.js` als monochrome native Vektor-Maske
verwendet (Körper, Augen und Stern-Aussparung), statt des alten Roboter-Symbols.
Die Systemoberfläche bestimmt die Farbe der Kachel.

Die isolierte x86-Review-APK enthält weder Tile-Service, Ressourcen noch die
native Implementierung. Lokale Generator-/Overlay-Tests, acht APK-Parser-Tests
und die neuen strengen Produktions-Paketprüfungen decken den
Manifest-Berechtigungsschutz, die tatsächlichen APK/AAB-Vektoren und das
Fehlen im Offline-Paket ab. Keine reale Samsung-Kachel- oder Sperrbildschirm-
Abnahme behauptet; diese bleibt separat offen. Kein neuer Anbieter, keine
Datenbankänderung und keine neuen Kosten.

Android-Referenzen:

- https://developer.android.com/reference/android/service/quicksettings/TileService
- https://developer.android.com/about/versions/14/behavior-changes-14
