# Native Nexus-Inbox: Web-Annäherung und echter Ungelesen-Nachweis

Build-156-Vergleich (Lauf #25): Web-Raumkarte hatte Hintergrund, Zeit oben rechts
und einen echten Ungelesen-Badge; native Testvorschau fehlte der Badge, weil die
Offline-Fixture das native echte head/count-Fallback nicht unterstützte.
Die Produktionszählung wurde nicht als fehlend oder falsch ausgegeben.

- Native Nachrichtenzeile mit dezenter Kartenfläche, stärkerem ungelesen-Titel,
  Zeit und echter Anzahl in eigener rechter Spalte. Unbekannte Zahl bleibt unbekannt.
- Direkter Leerzustand nach bestätigter erfolgreicher Antwort, auch wenn Räume existieren.
  Gespräch starten öffnet die bestehende echte, von Nutzeraktionen abhängige Chat-Erstellung.
  Kein Leerzustand während Laden oder Fehler; keine automatische Nachricht.
- Nur Offline-Fixture: einfacher exakt begrenzter head/count-Query für synthetischen
  Testraum, andere Nachrichten/Owner ausgeschlossen, eigener Absender ausgeschlossen,
  Datum nach Lesemarkierung. Vorhandene Schreib- und Netzwerkblockade unverändert.
  Die synthetische eigene Kontakt-E-Mail entspricht dem Web-Testprofil.
- Tests: echte inboxWithPreviews-Berechnung mit einer fremden Nachricht (1) und
  gelesenem Verlauf (0), unvollständige/falsche Abfrage verweigert, 320/390
  Light/Dark JSX inkl. Badge und echte UX-Zustände. Neuer Emulatorvergleich verlangt
  tatsächlichen beobachteten Badge und Direkte-Leerzustand. Keine 1:1-Abnahme.
