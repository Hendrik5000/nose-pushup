# Neonhain: begrenzter Produktionspilot (Entwurf, standardmäßig AUS)

## Unveränderter Ausgangspunkt

PR #1027 hat private Mehrspieler-Räume und den tatsächlichen WebGL-Spielrenderer
in der isolierten Vorschau integriert; der Test mit zwei echten Chromium-Frames
und der isolierten PGlite-RPC bestand einschließlich Fahrzeuge beiderseits,
Fußgänger, Host-Schließung und Peer-Cleanup. In Produktion bleibt #1027 aus.

Die Datei `staging/neonhain-room-v2.sql` bleibt unverändert (Git-Blob
`f4fe0c146e71d7f5eb568f66ea2d3f1619acae6e`). Der alternative, additive Entwurf
`staging/neonhain-room-v2-production-pilot.sql` ist **keine automatische
Migration**. Er darf nicht nach dem Staging-SQL auf demselben Schema angewendet
werden. Beide Varianten verwenden dieselben privaten Raum-Tabellen und RPC-Namen.

Metadaten-only Vorprüfung vom 31.12.2026: das tatsächlich ausgewählte externe Alo
2027 Projekt `brbysefwzeokuelybkro` ist aktiv und in Frankfurt; DB-Größe ca.
19,1 MB. `public.user_blocks` und der bidirektionale, geprüfte
`public.alo_blocked(uuid,uuid)` SECURITY-DEFINER-Guard existieren.
`public.neonhain_room_v2(jsonb)` und `neonhain_room_private_v2` existieren
nicht. Keine Kontodaten gelesen, keine SQL-Änderung vorgenommen.

## Sicherheitsgrenzen

- Der SQL-Pilot legt ausschließlich das neue private Schema mit RLS, keinen
  direkten Client-Tabellenrechten, ein öffentliches SECURITY-INVOKER-RPC
  und private überprüfte Funktionen an. Keine bestehenden XP, Spielstände,
  Login-Konten oder App-Daten werden verändert.
- `pilot_config` wird standardmäßig deaktiviert angelegt; `sync_budget_left=0`;
  `pilot_members` enthält keine Einträge. Nur exakt zwei ausdrücklich
  freigegebene, angemeldete Nicht-Gastkonten sind zulässig. Keine echten
  Nutzer-IDs oder Geheimnisse werden in Git gespeichert.
- Jede Allowlist-Änderung deaktiviert den DB-Pilot und leert das Budget.
  Eine ausdrücklich neue Aktivierung rotiert die Generation: alte Räume und
  Leases können nicht wiederverwendet werden.
- Ein einziger Raum-Slot ist auf DB-Ebene eindeutig; maximal zwei Teilnehmer.
  Aktivierung und Raum laufen hart nach höchstens 15 Minuten ab, zusätzlich
  bleiben Host-/Gast- und Pose-Ausfallzeiten erhalten.
- Gesamter Pilot: höchstens 4000 zugelassene Sync-Abrufe je Aktivierung. Der
  450-ms-DB-Admission-Gate je Konto bleibt auch bei direkten RPC-Aufrufen
  vor jedem Raum-Lock bestehen. Erfolgreich zugelassene Syncs verbrauchen
  Budget selbst bei ungültiger Lease; abgewiesene Schnellpolls nicht.
  Statusabfragen erhalten keine Raumdaten und haben für die zwei freigegebenen
  Konten einen separaten 5-Sekunden-Takt.
- Die DB-Gate-Prüfung ist unmittelbar und unabhängig vom Web-Server. Server
  und UI verlangen zusätzlich explizite Flags und den exakten tatsächlich
  ausgewählten Produktionsursprung; die Vorschau-Regeln werden nicht
  gelockert. Die UI bleibt bis zur positiven eigenen Statusprüfung verborgen.
- Das Spiel bleibt netzlos, sandboxed und erhält nur anonyme Slots,
  Positionen und lokalen Kanal. Keine Änderungen an lokalen Saves, XP,
  Wettbewerben, Wirtschaft, Kollisionen oder gemeinsamem Weltzustand.

## Ressourcenrahmen

Zwei Accounts × ca. zwei Syncs/s × 900 Sekunden = ca. 3600 Syncs in 15 Minuten;
die harte Obergrenze ist 4000. Bei konservativ 1 KiB Snapshot-JSON wären das
höchstens ca. 4 MiB reine Snapshot-Payload je Aktivierung, ohne HTTP-/Auth-
Overhead, CPU, DB-WAL und andere App-Nutzung. Ein zugelassener Sync kann
Gate, Budget, Pose, Heartbeat und Raumzeile aktualisieren; die reale
DB-Last ist separat zu messen. Maximal zwei Statuschecks je fünf Sekunden,
zusätzlich zu begrenzten Erstellungs-/Beitrittsversuchen.
Supabase Free nennt 500 MB DB pro Projekt und 5 GB nicht-cached Egress pro
Organisation/Monat; tatsächlicher aktueller Egress und CPU-Spielraum müssen
vor Pilotbetrieb in der Usage-Ansicht geprüft werden. Keine kostenpflichtigen
Dienste oder Plan-Upgrades. Quellen:
https://supabase.com/docs/guides/platform/billing-on-supabase
https://supabase.com/docs/guides/platform/manage-your-usage/egress

## Abfolge für eine spätere ausdrückliche Freigabe

1. **Nur isolierte Test-Datenbank:** verifizierte, ausdrücklich genehmigte
   separate Umgebung; exakten SQL-Entwurf prüfen und erst nach Freigabe
   anwenden. Zwei synthetische, reguläre Testkonten ausdrücklich auswählen;
   kein Produktionskonto verwenden. Beide Flags und DB-Gate bleiben sonst
   aus. Testgerät/Netzwerk, Auth, direkte RPCs und Rechte prüfen.
2. **Isolierte Prüfung:** default off, Gast/Outsider, drittes Konto, falsche
   Lease, schnelle Direkt-RPC, ein Raum, zwei Teilnehmer, echte Fahr-
   und Fußbewegung, Blockierung, Reload/Kontowechsel, Budget/15-Minuten-Cutoff
   und De-/Reaktivierung mit alter Lease testen. Automatisierte PGlite-
   und WebGL-Tests sind kein Test auf echten Geräten oder im echten Netzwerk.
   RLS, Grants, Funktionseigentümer, schema exposure und Supabase Advisors
   nach Staging-Installation erneut prüfen.
3. **Separat genehmigte Produktionsmigration**, ausschließlich in Alo 2027
   `brbysefwzeokuelybkro`, mit SQL-Hash und Metadaten-Preflight; Gate AUS,
   keine Nutzerkennungen, keine Flags. Keine automatische Lovable-Migration.
4. **Separat genehmigte befristete Aktivierung:** ausdrücklich zwei
   freigegebene Testkonten im DB-Allowlist hinterlegen, mit
   `activated_at`, `enabled_until` (höchstens 15 min), `sync_budget_left`
   (höchstens 4000) und erst abschließend `enabled=true`. Der Server braucht
   `NEONHAIN_MULTIPLAYER_ENABLED=true`, der Client-Build
   `VITE_NEONHAIN_MULTIPLAYER_ENABLED=true`. Nur beide zusammen plus DB-
   Freigabe zeigen das Menü. Keine dieser Änderungen ist Bestandteil dieses
   PRs. Staging-Flags bleiben separat.
5. Überwachen: tatsächliche Datenbank-/App-Egress, CPU, Fehler, P95-Latenz,
   Raumdaten, Kontotrennung, keine Save-/Belohnungsänderungen. Bei Problemen
   sofort DB-Gate deaktivieren und Budget null setzen, anschließend Server-
   und Client-Flag zurücksetzen. Beide RPCs müssen danach direkte Anfragen
   verweigern. Keine bestehende Account-/Spielhistorie wird gelöscht.
   Ein späterer erneuter Pilot braucht frische Generation und ausdrückliche
   Freigabe. Kein allgemeiner Rollout ohne neue Entscheidung.

Rollback SQL (nur nach tatsächlicher Zustimmung zur Aktivierung, nicht im PR ausführen):

```sql
update neonhain_room_private_v2.pilot_config
set enabled=false,sync_budget_left=0 where singleton;
```
