# Mira: optionale verschlüsselte API-Key-Speicherung

## Read-only bestätigte Ausgangslage

- **Produktionszuordnung:** Die im Auftrag genannte Projektkennung ist bestätigt. Projektabfrage, Sitzungswerkzeuge und Client-Konfiguration verweisen auf dieselbe aktive, von Lovable verwaltete Instanz. Vorschau und veröffentlichte App verwenden diese eine Instanz.
- **Supabase Vault:** `supabase_vault` ist bereits installiert und aktiviert, Version `0.3.1`, Schema `vault`. Es wurde keine Extension installiert oder verändert. `pgsodium` ist im Katalog verfügbar, aber nicht installiert.
- **Getrennte Testumgebung:** Derzeit ist keine eigenständige Staging- oder Testdatenbank vorhanden beziehungsweise nachweisbar. Es gibt keinen offenen Lovable-Entwurf. Die vorhandenen lokalen Testskripte starten temporäre PostgreSQL-Datenbanken mit Supabase-ähnlichen Stubs; sie belegen weder Vault noch eine verwaltete Staging-Umgebung.
- **Migrationen:** Die automatische Datenbankbereitstellung und das Seeding sind im Repository ausdrücklich pausiert. Das bleibt unverändert.
- **Blocker für echte Vault-Datenbanktests:** Es fehlt eine nachgewiesen isolierte Datenbank mit Vault. Produktionsdaten dürfen dafür nicht verwendet werden.

## Sicherer Weg über eine isolierte Testumgebung

1. **Isolation zuerst, mit separater Freigabe:** Später einen Lovable-Entwurf mit eigener Testdatenbank anlegen. Das Ergebnis muss ausdrücklich eine eigene Testdatenbank ausweisen. Falls der Entwurf auf die Live-Datenbank zurückfällt oder die Isolation nicht eindeutig bestätigt werden kann, sofort stoppen und keine Migration oder Tests ausführen.
2. **Staging-Preflight nur lesend:** Projekt-/Umgebungszuordnung, Vault-Version, vorhandene Funktionen und deren Zugriffsrechte, Zieltabellen, RLS, Grants und Migrationshistorie abgleichen. Keine echten Anbieter-Schlüssel und keine produktiven Nutzerdaten verwenden.
3. **Minimale Vault-Integration entwerfen:** In `public` nur Metadaten wie Eigentümer, Anbieter, Vault-Referenz und Zeitstempel speichern; niemals Klartextschlüssel. Eigentümerbezogene RLS und minimale Grants vorsehen. Verwaltete Vault-Objekte selbst nicht verändern.
4. **Save/Use/Delete strikt serverseitig:** Jede Operation authentifiziert die Sitzung und leitet die Nutzer-ID ausschließlich aus dieser Sitzung ab. Keine vom Browser wählbare Nutzer-ID und kein Admin-Bypass. Vor Benutzung oder Löschung Eigentum an der konkreten Vault-Referenz prüfen. Entschlüsselung nur flüchtig im jeweiligen serverseitigen Anbieteraufruf.
5. **Browser erhält nur Status:** Oberfläche und Serverantworten liefern beispielsweise Anbieter, „gespeichert/nicht gespeichert“ und Fehlerstatus, aber niemals Klartextschlüssel oder entschlüsselte Vault-Werte. Schlüssel nicht in URLs, Logs, Fehlern, Analytics oder Fehlerberichte aufnehmen.
6. **Bestehendes Verhalten bleibt Standard:** Die bisherige Tab-Speicherung bleibt unverändert und voreingestellt. Verschlüsselte Kontospeicherung ist pro Anbieter eine ausdrückliche Opt-in-Option. Fehlt die Datenbankfunktion, bleibt die Option deaktiviert; bestehende lokale Schlüssel werden nicht stillschweigend übertragen.
7. **Tests ausschließlich synthetisch:** Mit zwei Testkonten sowie anonymem Zugriff Save/Use/Delete, fremde Vault-Referenzen, direkte Tabellen-/RPC-Zugriffe, Wiederholungen und Löschung prüfen. Sicherstellen, dass keine Antwort und kein Protokoll Schlüsselmaterial enthält. Anbieteraufrufe durch Scheinantworten ersetzen; keine echten Gemini- oder OpenRouter-Anfragen als Test.
8. **Manuelle Staging-Freigabe:** Migration und Code diffbasiert prüfen, Migrationshistorie abgleichen und erst nach ausdrücklicher Freigabe auf der nachgewiesenen Testdatenbank anwenden. Anschließend Datenbanktests und Browserprüfung ohne echte Schlüssel durchführen.
9. **Manuelle Produktionsfreigabe getrennt:** Erst nach erfolgreicher isolierter Abnahme und erneuter ausdrücklicher Freigabe die Produktionsmigration über den vorgesehenen manuellen Weg ausführen. App-Veröffentlichung bleibt ein weiterer, separater manueller Schritt; kein automatischer Publish.

## Sicheres Roll-forward

- Bei fehlgeschlagener oder noch nicht angewendeter Migration keine Alt-Tabellen oder Vault-Einträge automatisch löschen.
- Die neue Kontospeicherung bleibt bis zum nachgewiesenen Datenbankstand deaktiviert; die bisherige Tab-Speicherung funktioniert weiter.
- Bei Fehlern zuerst die App-Kompatibilität wiederherstellen beziehungsweise die Option abschalten. Eine erneute Migration erfolgt nur nach erneuter Prüfung und Freigabe.
- Gelöschte Benutzer-Schlüssel können nicht wiederhergestellt werden; die Oberfläche muss deshalb vor dem Löschen eindeutig bestätigen lassen und danach nur den Status anzeigen.
