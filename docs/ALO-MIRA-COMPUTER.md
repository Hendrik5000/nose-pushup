# Miras Arbeitscomputer

Die erste Stufe ist ein tatsächlich verwendbarer, tab-lokaler Text-Arbeitsbereich, kein
Betriebssystem, keine VM und keine entfernte Shell. Jeder Auftrag beginnt leer und erhält eine
eigene Lease; Kontowechsel (auch A → B → A), neue Aufträge und Neuladen verwerfen den Bereich.
Beendete Aufträge behalten ihre Dateien zur Ansicht durch den aktuellen Nutzer bis zum nächsten
Auftrag. Kein bestehender Alo-Datensatz, keine Datenbank, keine Browser-Dateien oder Tokens werden
automatisch eingelesen. Texte werden nicht ausgeführt oder automatisch exportiert.

## Schnittstelle

- `beginMiraComputer(owner, taskId)` bindet eine Lease an den aktiven Alo-Kontokontext.
- `lease.run(args, abortSignal)` liefert ein tatsächliches Ergebnis und eine kurze Statusmeldung.
- `lease.seal()` deaktiviert Agentbefehle; `lease.revoke()` verwirft alle Daten.
- `MIRA_COMPUTER_TOOL` und `COMPUTER_AGENT_INSTRUCTIONS` definieren das Tool für den Agenten.
  Mira führt die Befehle im Agentenmodus tatsächlich aus und erhält das echte Ergebnis zurück.
- Recherche und Arbeitscomputer können im selben Auftrag verwendet werden, aber Recherche muss
  zuerst erfolgen. Ab dem ersten Computer-Aufruf sind die Netzwerk-Werkzeuge gesperrt. Der
  ausgewählte KI-Anbieter erhält die Auftragsergebnisse, um sie zu bearbeiten; weitere Webdienste
  erhalten keine Workspace-Inhalte. Ein neuer Auftrag beginnt wieder leer.
- Die 13 reinen Alo-Werkzeugoperationen arbeiten mit ausdrücklich angegebenen Werten und denselben
  Berechnungen wie die vorhandenen Werkzeuge. Sie greifen nicht auf Kontodaten zu, schreiben
  nichts und vergeben keine XP.
- Unterstützt: pwd, list, cd, mkdir, read, write (create/replace/append), rename, wc, search
  (literale Suche, keine freie RegExp). Kein Shell-Code, keine Netzwerkverbindung.
- Das Menü »Arbeitscomputer« in Mira Agent zeigt tatsächliche Dateien und Befehle. Der Nutzer
  kann eine Datei explizit als ungefährlichen Text herunterladen. Andere externe Transfers sind
  nicht Teil dieses Moduls und brauchen eine ausdrückliche Freigabe.
- Pfade sind ausschließlich innerhalb /workspace erlaubt. Begrenzung auf 48 Einträge, 16 KiB
  UTF-8 pro Datei, 96 KiB insgesamt, 100 Aufrufe. Erkennbare Zugangsdaten werden abgelehnt.
  Die Erkennung ist kein vollständiger Secret Scanner; daher niemals echte Secrets einspeisen.
- Befehlsprotokoll enthält Operation, virtuellen Pfad und Status, keine Dateiinhalte.

## Ein echter Computer als nächste Stufe

Für echtes Terminal, Browser-Screenshots und Programmausführung braucht Mira eine getrennte
Rechenumgebung pro autorisiertem Auftrag, mit CPU/RAM/Zeitlimits, ohne gemountete private
Dateien oder Secrets, Netzwerk standardmäßig gesperrt, auftragsgebundener Authentifizierung,
expliziten Freigaben für Transfers und zuverlässigem Löschen der VM beim Ende des Auftrags.

- [Vercel Sandbox](https://vercel.com/docs/sandbox/pricing) führt Code in isolierten Umgebungen
  aus. Hobby hat ein begrenztes kostenloses Kontingent, allerdings ist Hobby nur für persönliche
  nichtkommerzielle Projekte vorgesehen. Kein dauerhaft kostenloser Computer für beliebig viele
  Nutzer; tatsächliche Eignung, Quoten und Netzrichtlinien vorher prüfen.
- [GitHub Codespaces](https://docs.github.com/en/codespaces/troubleshooting/troubleshooting-included-usage)
  enthält bei persönlichen GitHub-Konten begrenzten kostenlosen Entwicklungsrechnerzugang.
  Das ist kein isolierter öffentlicher Endnutzer-Computerdienst. Keine Verwendung dieses
  Kontingents für Alo ohne separate Architektur- und Kostenprüfung.
- Ein dedizierter Rechner mit lokal isoliertem Worker wäre ohne neuen Hostingvertrag möglich,
  müsste aber eingeschaltet bleiben. Vor Einrichtung sind Zustimmung und eine separate
  Sicherheitsprüfung erforderlich.

Keine Registrierung, Aktivierung, Ausgabe, Produktionsmigration oder externe Bereitstellung
ist Bestandteil dieses PRs. Im lokalen Modell gibt es keine zusätzlichen Compute-Kosten;
gewöhnliche KI-Modelllimits gelten weiterhin.
