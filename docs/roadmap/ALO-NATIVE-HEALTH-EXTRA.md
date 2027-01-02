# NATIVE-SYS-11 – Health Connect: weitere Tageswerte

Android 14+ mit verfügbarer Health-Connect-Plattform. In Gesundheit → Quellen
können Nutzer bewusst jeweils Puls (Tagesdurchschnitt), Distanz, Trainingsdauer
und durchschnittliches Gewicht auswählen. Der getrennte Button fordert nur die
ausgewählten Leserechte an. Es werden ausschließlich die tatsächlich
erteilten Rechte abgefragt, Aggregation durch die offizielle Android-API.
Nicht vorhandene Werte erscheinen nicht als Null; gültige Nullsummen bleiben
sichtbar. Keine Bewertung oder medizinische Interpretation.

Puls, Distanz, Trainingsdauer und Gewicht sind hier reine Gerätevorschau.
Keine Speicherung, kein Export, kein Netzwerk, kein Anbieteraufruf und keine
automatische Übertragung an Alo, auch nicht im Hintergrund. Das vorhandene
separate explizite Speichern von Schritten, Energie und Schlaf bleibt erhalten.
Alte Tages-/Konto-/Sitzungsergebnisse werden verworfen. Der isolierte Emulator
verweigert Health-Connect-Abfragen, zusätzliche Leserechte sind auch im
APK-Manifest-Guard geblockt. ARM64 und x86-Paketprüfung verlangen die neue
Native-Methode als DEX-Methodenmarker.

Offizielle Android-Plattformreferenzen:
- https://developer.android.com/reference/android/health/connect/datatypes/HeartRateRecord
- https://developer.android.com/reference/android/health/connect/datatypes/DistanceRecord
- https://developer.android.com/reference/android/health/connect/datatypes/ExerciseSessionRecord
- https://developer.android.com/reference/android/health/connect/datatypes/WeightRecord

Synthetische Prüfung: konkrete Auswahl/teilweise und verweigerte Rechte,
stale permission/read, Tageswechsel, Einheiten, kontrollierte Anzeige ohne
Provider, Vorschau ausblenden, abgelaufene Konto-Lease, Emulatorisolierung.
Reale Hardware, Verfügbarkeit der Datenquelle (Samsung Health/andere App),
Kotlin und vollständige GitHub-CI noch separat abzunehmen.
