# Browser-CI: Aufwand vorhandener Barrierefreiheitsprüfungen reduzieren

Die vorherigen zwei Shard-Gewichtungsversuche (PR #979) haben keinen
verlässlichen Laufzeitvorteil gezeigt. Deshalb bleiben die bestehenden sechs
Shard-Gewichte und alle Pflichtprüfungen zunächst erhalten.

Dieser Ansatz reduziert ausschließlich Berechnungsaufwand:

- Die feste axe-Bibliothek wird im selben Browserkontext wiederverwendet.
  Jedem Aufruf folgt weiterhin ein vollständiger neuer axe-Lauf; Ergebnisse
  werden nicht zwischengespeichert, Regeln nicht gelockert.
- Die Icon-Kontrastprüfung verwendet dieselbe Screenshot-Aufnahme, dieselben
  sichtbaren Elemente, dieselbe dominante RGB-Hintergrundfarbe (inklusive
  Gleichstandsregel), dieselbe relative Luminanz und den unveränderten
  Schwellenwert 3:1. Gepackte Ganzzahl-Farben und eine lineare Häufigkeitssuche
  vermeiden String-Erzeugung, Sortierung und temporäre Arrays pro Pixel.
- Der lokale Regressionstest vergleicht die exakten Zahlen des alten und neuen
  Algorithmus an 204 deterministischen synthetischen Beispielen einschließlich
  Häufigkeitsgleichständen, Transparenz und vielen Farben.
- Ein zusätzlicher Browser-Test prüft, dass eine zunächst unbeschriftete
  Schaltfläche nach der Interaktion neu bewertet wird und eine erneute
  Verletzung erkannt wird.

Lokaler Mikrobenchmark (1000 künstliche 24×24-Iconpuffer, identische Ergebnisse):
alte Berechnung 192/121/117/120 ms, neue Berechnung 20/23/17/17 ms.
Das misst nur die Pixelmathematik, nicht den gesamten Browser- oder CI-Lauf.
Ein tatsächlicher Zeitgewinn im vollständigen CI muss separat gemessen werden.
