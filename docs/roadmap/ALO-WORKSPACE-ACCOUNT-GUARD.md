# Alo Workspace: kontogebundener Cloud-Abgleich

Status: implementiert und isoliert getestet; GitHub-CI und Produktionsmigration noch offen.

- Ein laufender Abgleich gehört genau einem Konto und einer Anmelde-Epoche. Ein
  Kontowechsel verwirft veraltete Antworten und stoppt weitere Schreibanfragen.
- Der Server prüft bei jedem neuen RPC die erwartete Konto-ID gegen die
  authentifizierte ID. Aufeinanderfolgende Änderungen bleiben revisionsgebunden.
- Direkte Schreibrechte werden nicht erweitert; die öffentliche RPC-Oberfläche
  verwendet SECURITY INVOKER, privilegierte Funktionen liegen im privaten Schema.
- Alte registrierte Clients behalten ihre bisherigen RPCs. Die neuen Clients
  übergeben ausdrücklich die erwartete Konto-ID. Gastkonten bleiben lokal.
- Beim bestätigten Cloud-Löschen muss der automatische Abgleich ausgeschaltet
  bleiben; ausstehende Requests desselben Kontos werden zunächst abgeschlossen.
- Keine Nutzerdaten werden durch die Migration geändert.

Abnahme: isolierte Konten A/B, Gast und anon; falsche erwartete ID, alte
Kompatibilitäts-API, lokale Änderungen während eines Requests, A→B→A-Wechsel,
Konflikte, weitere Revisionen und Löschreihenfolge. Keine realen Konto- oder
Löschtests in Produktion. Nach erfolgreicher CI: Migration gesondert prüfen,
Tabellenrechte/RLS und unveränderte Bestandsanzahl verifizieren und dann
veröffentlichen.
