# Native Android: Alo-Schnellzugriff als Startbildschirm-Widget

NATIVE-SYS: tatsächlicher Android-AppWidgetProvider für den Homescreen,
kein In-App-Mockup und keine WebView. Vier native Felder öffnen Mira, Nexus,
Training oder Werkzeuge über die bestehenden exakt erlaubten internen
Shortcut-URIs. Die expliziten unveränderlichen PendingIntents öffnen nur die
eigene MainActivity; der vorhandene Kontowechsel-/Entwurfs-/Auftrags-Schutz
bleibt unverändert. Keine automatische Aktion, kein Parameter, keine Daten
aus dem Konto, kein Netz und kein Hintergrundintervall.

Das Widget erscheint über die normale Android-Widget-Auswahl (Alo ·
Schnellzugriffe). Es ist ausschließlich für den Startbildschirm definiert.
Kein automatisches Anheften und keine Anzeige von Chat-/Gesundheitsdaten auf
dem gesperrten Gerät. Auf dem isolierten x86-Testpaket wird es vollständig
ausgeschlossen: geprüfte Kotlin-Quelle wird durch ein leeres Package ersetzt,
kein Widget-Empfänger, keine Ressourcen und keine Produktions-URI.

Prüfungen: wiederholbare Manifest-/Ressourcenerzeugung, fünf gültige XML-Dateien,
vier feste native Ziele und immutable PendingIntents, Ablehnung unreviewter
Quellen und exakter Emulator-Isolationstest. Die Paketprüfung verlangt den
tatsächlichen kompilierten Widget-Empfänger, Provider, vier Steuerelemente und
Implementierung im APK/AAB. Physische Samsung-Launcher-Auswahl, Anzeige,
Größe, Tippverhalten und kontogebundener Kalt-/Warmstart bleiben getrennte
Abnahmen. Daten-Widgets (Health, Aufgaben, Training) erst nach eigenständigem
Datenschutz-/Lebenszykluskonzept; keine vollständige System-Abnahme behauptet.

Android-Referenz: https://developer.android.com/develop/ui/views/appwidgets
