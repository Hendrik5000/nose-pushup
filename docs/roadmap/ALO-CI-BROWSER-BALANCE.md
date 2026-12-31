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
