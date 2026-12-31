# Dashboard-Aufgaben und Alo-Arbeitsbereich

## Verhalten

- Dashboard-Aufgaben, Wochenblick und Life RPG lesen dieselbe zusammengeführte,
  kontogebundene Sicht aus alten lokalen Aufgaben und dem vorhandenen Arbeitsbereich.
  Bereits übernommene Aufgaben und deren Löschmarkierungen werden nicht doppelt gezählt.
- Neue Dashboard-Aufgaben landen im existierenden Alo-Arbeitsbereich und sind dort
  sowie für vorhandene Mira-Aufgabenfunktionen verfügbar. Der bisherige freiwillige
  Cloud-Abgleich bleibt maßgeblich; keine neue Datenbank oder Freigabe.
- Alte Aufgaben bleiben zunächst ausschließlich lokal. Die Übernahme zeigt vor
  Bestätigung ausdrücklich, ob Cloud-Abgleich aktiv ist. Geänderte Konten, alte
  Anmelde-Epochen, abweichende Einträge, Konflikte und vorhandene IDs verhindern
  unsichere Änderungen. Es gibt keine automatische Übernahme.
- Die Übernahme speichert zunächst die vollständige Arbeitsbereichskopie, entfernt
  dann nur die ausgewählten alten Einträge. Wenn das Entfernen der lokalen Kopie
  fehlschlägt, wird sie nicht doppelt gezählt und bleibt als Sicherung erhalten.
- Titel, Fälligkeit, tatsächliche Erledigungszeit und ursprüngliche Felder bleiben
  erhalten. Fehlende/mehrdeutige alte Zeitstempel werden nicht als echte Uhrzeit
  interpretiert; ursprüngliche Angaben bleiben bei Übernahme im Datensatz erhalten.
- Bearbeitung und Erledigung ändern nur die betroffene Zeile. Nicht angezeigte
  Arbeitsbereichsfelder werden nicht überschrieben; Sammellöschung mit Workspace
  benötigt eine weitere ausdrückliche Bestätigung.

## Abnahme

178 lokale Dashboard-/Wochenblick-/Stundenplan-Regressionsprüfungen einschließlich
sechs neuer Verhaltensprüfungen für zusammengeführte Daten, explizite Übernahme,
Kollision/Löschmarker, beschädigten Speicher, Kontowechsel und echte Zeitstempel.
Neue Browserprüfung mit synthetischem Konto deckt Ansicht, Erstellung,
Erledigung, Wochenzähler, bestätigte Übernahme und Neuladen ab. GitHub-CI,
Veröffentlichung und echter Mehrgeräte-Test werden gesondert nachgewiesen.
