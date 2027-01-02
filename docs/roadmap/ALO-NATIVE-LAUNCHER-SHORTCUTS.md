# NATIVE-SYS-15: Android-Launcher-Schnellzugriffe (Teilfunktion)

Alo bietet vier statische Schnellzugriffe im Android-Launcher (ab Android 7.1):
Mira, Nexus, Training und Werkzeuge. Jeder öffnet eine echte native Ansicht, keine
Website, keinen Provider und keinen automatischen Auftrag. Individuelle Auswahl
oder eine explizite Android-Anheftanfrage sowie direkter Spotlight-Einstieg bleiben
weitere Aufgaben. Unterstützende Launcher können statische Schnellzugriffe selbst
auf den Homescreen ziehen. Samsung-One-UI-Anzeige und Start auf physischer
Hardware müssen separat geprüft werden.

Nur vier vollständige, feste App-URIs werden angenommen. Query, Fragment,
Kontokennung, OAuth, Netzwerk-URL und zusätzliche Aktionen werden ignoriert. Der
Startlink gilt höchstens einmal: Er kann auf die anfängliche Sitzungswiederherstellung
warten, aber niemals einen Login oder Kontowechsel überdauern. Warm-Intents gelten
nur für das aktuelle Konto und dessen Sitzungsgeneration. Kein bestehender
Mira-/Nexus-Entwurf wird verworfen; aktive Verarbeitung und Sprache blockieren
den Wechsel. Von anderen laufenden Ansichten aus ist beim Warm-Start eine
ausdrückliche Bestätigung nötig, damit kein ungesicherter Bearbeitungsstand
ungefragt geschlossen wird. Ein verzögertes Bestätigen prüft das aktuelle Konto,
die Route, den neuesten Shortcut und neue Eingaben erneut.

Die Shortcut-Deklaration sitzt an der vorhandenen MainActivity, mit vier eigenen
kleinen Vektor-Icons und deutschen Labels, ohne neue Berechtigungen oder
Abhängigkeiten. Die Android-Produktionstestpakete werden auf tatsächlich
eingebundene Manifest-Metadaten, vier exakt erlaubte Intent-Ziele im kompilierten
APK-XML und die zugehörige AAB-Ressource geprüft. In der separaten isolierten
x86-UI-Testkopie werden Shortcut-Ressourcen und Manifest-Metadaten nicht
eingebaut, eingehende Links sind durch eine Nichtstun-Bindung ersetzt und der
bisherige Offline-Wächter verlangt weiterhin echte Launcher- und APK-Isolation.
Es gibt keine echte Launcher-Abnahme im Offline-APK.

Lokale Nachweise: reiner Routing-/Account-/Kalt-/Warmstart-Race-Test,
tatsächlicher eingehender Adapter mit synthetischen Ereignissen, tatsächlicher
Shell-Effect inklusive verspäteter Bestätigung und Kontowechsel, Manifest-/
Ressourcengenerator und negative APK-Parser-Tests. Vollständiger Android-Build und
echtes Galaxy-Gerät sind davon getrennt.

Referenz: [Android Developers – App shortcuts](https://developer.android.com/develop/ui/views/launch/shortcuts/creating-shortcuts).
