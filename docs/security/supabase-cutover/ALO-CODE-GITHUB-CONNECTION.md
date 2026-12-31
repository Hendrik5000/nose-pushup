# Alo Code: automatisch erneut verbinden

Status: vorbereitete getrennte Migration; vor Live-Freigabe exakt mit aktiver Supabase-Datenbank und zwei synthetischen Konten prüfen. Keine echten GitHub-Schlüssel für Tests.

- Ein Fine-grained Token nur für das gewählte Repository kann nach ausdrücklichem Opt-in verschlüsselt im bestehenden Vault abgelegt werden. Status enthält nur Repository, Verbindungs-ID und Zeitstempel.
- Pro bestätigtem Alo-Konto eine gespeicherte Verbindung. Login und aktive Sitzung werden für jede Aktion verifiziert; Gastkonto und fremde Sitzung ausgeschlossen. Eine neue Verbindungs-ID invalidiert alte Zugriffe; konkurrierende Speicherung wird erkannt.
- Der Server sendet den Token nur an api.github.com, nie an Browser, Modelle, Logs oder Notizen. Repository und erlaubte Endpunkte sind fest begrenzt. Kein Redirect, keine fremden Repositories, keine direkte Aktualisierung von main, kein Force Push.
- Beim Öffnen lädt Alo Code einmal die Metadaten. Bei Mira und gültigem Zugang lädt es das zuletzt gespeicherte Repository; keine KI-Anfrage, kein Push oder PR. Bei falschem/abgelaufenem Token wird erneute Verbindung angeboten. OmniRoute benötigt weiterhin seinen separat eingegebenen Schlüssel.
- Explizites Trennen entfernt den verschlüsselten Zugang; Logout entfernt die lokale Sitzung, nicht den gewollten gespeicherten Zugriff. Nutzer können ihn auch in den Einstellungen löschen. Konto-Löschung entfernt den Vault-Eintrag.
- Normaler Tab-Zugang ohne Speicherung bleibt möglich. Eine bestehende Auswahl wird bei Abweichung nicht still überschrieben.
- Erst nach produktiver DB-Freigabe und geprüftem Status ist das Opt-in verfügbar. SQL: alo-code-github-vault.sql. Bestehende Mira-Schlüssel und Daten bleiben unberührt.
