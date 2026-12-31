# Browser-CI: gemessene Verteilung

Drei erfolgreiche PR-CI-Läufe am 31.12.2026 (52872960841, 52875681996, 52878202770) enthielten jeweils 474 Browserprüfungen in sechs Shards.

| Shard | Bisherige Testanzahl | Median Browser-Schritt, s | Median der einzelnen Testlaufzeiten aufsummiert, s |
| ----- | -------------------: | ------------------------: | -------------------------------------------------: |
| 1     |                   35 |                       246 |                                                714 |
| 2     |                  125 |                       422 |                                               1149 |
| 3     |                   57 |                       265 |                                                737 |
| 4     |                  115 |                       349 |                                                994 |
| 5     |                   83 |                       318 |                                                904 |
| 6     |                   59 |                       289 |                                                823 |

Der langsamste Shard bestimmt, wann die Pflichtprüfung abgeschlossen ist.
Die neue Gewichtung `52:101:68:103:87:63` basiert auf den Medianen der
einzelnen Tests aus den drei Läufen und den bisherigen Testgrenzen. Im Modell
liegen die aufsummierten Testzeiten je Gruppe bei 879–897 Sekunden statt
714–1149 Sekunden. Das ist eine Schätzung, kein nachgewiesener Zeitgewinn:
parallele Worker, veränderte Testreihenfolge und Runner-Last beeinflussen die
tatsächliche Dauer.

Alle sechs Shards, drei Worker je Shard, Browser-Tests, Android-/Neonhain-Tests
und die unbedingten Pflichtaggregatoren bleiben unverändert. Kein Test wird
bewusst ausgelassen. Runner/Chromium-Installation bleiben für diesen Vergleich
gleich; die Installation dauerte meist 15–35 Sekunden, in einem Ausreißer
546 Sekunden. Einen Runner-Wechsel getrennt messen, falls der Ausreißer
wiederholt auftritt.

Abnahme: exakte CI des neuen PR-Heads vollständig grün, sämtliche erwarteten
Browserprüfungen in Summe genau einmal vorhanden, reale Schrittlaufzeiten
mit den Baselines vergleichen. Keine Beschleunigung versprechen, bevor der
gemessene Vergleich sie trägt.

## Zweite Messung

Der erste Versuch (CI 52881486327) war vollständig grün: 475 von 475
Browserprüfungen, 475 eindeutige Testnamen und dieselbe Menge wie im
vorherigen CI-Lauf 52880473818. Browser-Schrittzeiten je Shard: 342, 345,
372, 270, 245 und 417 Sekunden. Das Maximum von 417 Sekunden liegt nahe
am älteren Median (422 Sekunden), aber über dem unmittelbar vorherigen
Maximum von 368 Sekunden. Ein Nutzen ist damit noch nicht nachgewiesen.

Die zweite Gewichtung `47:103:67:117:83:58` verwendet fünf Messläufe,
normalisiert die Einzeltestzeiten je Lauf anhand der medianen relativen
Geschwindigkeit, und verteilt die normalisierten Mediane neu. Modellierte
Gruppensummen: 882–886 statt 762–940 Sekunden. Die volle Testabdeckung,
Runner, Worker, Installationsschritte und Pflichtaggregate bleiben gleich.
Bei erneut fehlendem Laufzeitvorteil keine Beschleunigung behaupten und
keine schlechtere Verteilung übernehmen.

## Ergebnis und Entscheidung

Der zweite Versuch (CI 52882906198) bestand ebenfalls alle 475 eindeutigen
Browserprüfungen, ohne Auslassungen oder Duplikate. Die Browser-Schrittzeiten
waren 223, 261, 388, 312, 438 und 365 Sekunden. Das Maximum von 438 Sekunden
liegt über dem alten Median und über dem unmittelbar vorherigen Lauf.
Eine beschleunigte Verteilung ist damit nicht belegt.

Die vorherigen Gewichte `31:113:52:105:76:54` bleiben im produktiven Workflow
unverändert. Dieser PR dokumentiert die Ergebnisse und prüft zusätzlich, dass
alle sechs Gewichtungen positive ganze Zahlen sind. Nächster sinnvoller
Versuch: den Aufwand innerhalb der wiederholten Barrierefreiheits- und
Kontrastprüfungen messen und ohne Weglassen von Prüfungen reduzieren.
