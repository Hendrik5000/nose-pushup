# Nexus: Zugriff nach Ende einer Freundschaft / Gruppenmitgliedschaft

Entwurf; nicht produktiv ausführen. Die vorhandenen Supabase-Migrationen und Seeds bleiben deaktiviert. Zuerst eine getrennte, ausdrücklich genehmigte Testumgebung verwenden, danach exakt diese Migration freigeben lassen. Die Änderungen an der Oberfläche sind ohne die SQL-Regel keine Autorisierungsgrenze.

## Abnahme
- Aktive Freunde können DM-Verlauf, Treffer und Bildpfade lesen; fremde Nutzer nicht.
- Nach Entfernen der Freundschaft verlieren beide Seiten den Lesezugriff auf alte DMs und können keine neuen Bild-URLs ausstellen. Entfernte Gruppenmitglieder verlieren den Gruppenzugriff.
- Öffentliche Räume bleiben auffindbar und lesbar; private Daten anderer Buckets werden nicht freigegeben.
- Eine schon ausgegebene Bild-URL kann bis zu ihrem Ablauf weiter funktionieren; künftig fünf statt sechzig Minuten. Neue Uploads verwenden kurze Cache-Laufzeiten. Eine bereits heruntergeladene Kopie lässt sich nicht zurückholen.
- Die bestehende Löschrichtlinie bleibt unverändert. Supabase Storage kann bei Löschungen zusätzlich SELECT verlangen; daher im isolierten Test auch das Entfernen eigener aktiver und ehemaliger Uploads prüfen. Bei Bedarf ausschließlich einen authentifizierten Owner-Cleanup ergänzen, nicht die Leserechte wieder öffnen.
- Die Chat-Ansicht verwirft veraltete asynchrone Antworten und prüft sichtbare private Chats erneut. Auch Wechsel, Reconnect, Ablauf eines Bildlinks und Fokuswechsel in zwei Testkonten verifizieren.

## Lokaler SQL-Test
Die beigefügte Fixture benutzt keine echten Daten. In einer temporären Kopie mit lokal installiertem `@electric-sql/pglite@0.6.4` die Datei `docs/security/nexus-policy-test.mjs` über Node ausführen. Die PostgreSQL-WASM-Prüfung deckt authentifizierte Rollen, Freundschaft, fremde Nutzer, entzogenes Recht, Gruppenwechsel, öffentliche Räume, Suche, ungültige Bildpfade und anonyme RPC-Rechte ab. Dies ersetzt nicht den Test des existierenden Lovable-Entwurfs. PGlite ist absichtlich keine Produktivabhängigkeit.
