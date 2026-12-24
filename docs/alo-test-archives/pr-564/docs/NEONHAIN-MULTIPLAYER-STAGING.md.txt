# Neonhain: private Raumcode-Vorschau

Noch nicht live. Die Datenbankdatei `staging/neonhain-room.sql` bleibt bewusst außerhalb der automatisch ausgeführten Migrationen. Das bestehende Migrations- und Seeding-Verbot bleibt unverändert. Nicht auf Alo-Produktion anwenden.

## Getrennte Umgebung

- Ein nachweislich separates, freigegebenes Supabase-Projekt mit eigenen Testkonten verwenden. Keine Produktivdaten kopieren. Die Vorschau darf auch eine lokale Instanz sein.
- Nur für diese Vorschau `VITE_NEONHAIN_MULTIPLAYER_PREVIEW=true`, serverseitig `NEONHAIN_MULTIPLAYER_PREVIEW=true` und `NEONHAIN_MULTIPLAYER_STAGING_URL` auf deren Supabase-Ursprung setzen. Client und Server müssen dieselbe isolierte Supabase-Instanz verwenden. Der bekannte Produktionshost wird zusätzlich abgelehnt.
- RPC und private Tabellen zuerst dort überprüfen. Die Tabellen haben keine Clientrechte. Server und Datenbank prüfen Auth bzw. Mitgliedschaft unabhängig von der Oberfläche. Gastkonten sind ausgeschlossen.
- Das Alo-Elternfenster übernimmt Auth und Positionsaustausch. Das Spiel bleibt ein netzloses, isoliertes srcDoc-Iframe. Es sieht nur begrenzte Positionsdaten, keine Konten, Links, Tokens oder Raumcodes.
- Für den ersten Ausbau: bis zu vier Personen, keine gemeinsame Mission, Kollision, Ökonomie oder Chat. 15 Minuten Leerlauf, abwesende Fahrer nach acht Sekunden nicht mehr sichtbar. Nur die aktive Raumansicht auf beiden Geräten im Test als bestätigt zählen.

## Abnahme vor einer Freigabe

1. Zwei getrennte Browserprofile mit zwei regulären Testkonten. Host legt Raum an und kopiert den Code; Gast mit Konto tritt bei. Nicht angemeldete und anonyme Besucher dürfen nicht beitreten.
2. In beiden Richtungen fahren und aussteigen; das jeweils andere Fahrzeug bzw. die Figur muss sich bewegen. Den Singleplayer außerhalb eines Raums gegenprüfen.
3. Beitritt in fremde Räume ohne Code scheitert, und ein rausgegangener Spieler bekommt keine neuen Positionsdaten. Host schließt Raum und beide Spiele löschen die Fremdansichten.
4. Mobil und Desktop prüfen; insbesondere Spiel-Eingabe, Tastaturfokus und Hoch-/Querformat sollen unverändert funktionieren.
5. Vorschau getrennt vom Live-Veröffentlichungsstatus notieren. Produktion nur nach gesonderter Freigabe.

Lokale SQL-Abnahme: optionales, exakt gepinntes PGlite 0.3.15 außerhalb des Projekt-Ökosystems installieren und `PGLITE_PATH` auf das installierte Modul zeigen lassen. `node --test tests/neonhain-room-db.cjs` führt das SQL in einer frischen flüchtigen Instanz mit synthetischen Konten aus. Das ist kein Supabase-Auth- oder Hosted-Staging-Test.

Die optionale WebGL-Prüfung läuft mit lokal installiertem Playwright Chromium: `node tests/neonhain-room-webgl.cjs`. Bei einem separat installierten Testbrowser kann `CHROMIUM_PATH` gesetzt werden. Der Test verwendet zwei getrennte, isolierte Spielframes und synthetische Positionsmeldungen, keinen gehosteten Backend-Dienst.
