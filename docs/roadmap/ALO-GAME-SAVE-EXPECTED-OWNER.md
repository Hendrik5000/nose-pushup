# Spielstände: sicherer Konto- und Geräteabgleich

Neonhain verwendet die bestehende manuelle Kontosicherung mit drei Slots und revisionsgebundenen Änderungen. Die eigentliche Spielwelt, das lokale Autosave-System, bestehende Daten, XP und das Speicherformat bleiben unberührt.

- Beide neuen RPCs prüfen im selben Datenbankaufruf die erwartete Konto-ID. Alte registrierte Clients behalten ihre bisherigen APIs, nun als öffentliche Invoker statt Definer.
- Privilegierte Funktionen liegen im privaten Schema mit leerem Suchpfad; Gäste können nicht über die neuen APIs lesen oder schreiben. Direkte Tabellenrechte werden nicht erweitert.
- Der Browser verwirft veraltete Antworten auch bei einem Konto-Wechsel A → B → A. Nur ein bestätigter Revisionswechsel aktualisiert das lokale Sync-Merkmal. Der manuelle Ersetzen-Dialog und die CAS-Konfliktprüfung bleiben erhalten.
- Isolierte Tests prüfen Konto A/B, Gast/Anon, Service-Leseverhalten, ungültige Slots/Revisionswerte, Größenbegrenzung und Altdaten.

Keine Produktionsspielstände werden durch die Migration angelegt oder geändert.

Die Migration setzt die bereits auf der freigegebenen Alo-2027-Datenbank installierte historische Spielstand-Tabelle voraus. Auf einer uninitialisierten Datenbank bricht sie vor der ersten Änderung ab. Der isolierte historische Schema-Test installiert seine Abhängigkeiten bewusst vor der nachgelagerten Sicherheitsmigration.
