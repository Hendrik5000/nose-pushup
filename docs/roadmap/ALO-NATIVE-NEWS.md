# Native Alo News – Kandidat

Basis: Web-/Native-Main `51f07bc2ce93ebe74f8a13a7c82bd7b4abfa3628`.

## Umfang

- Echte Expo/React-Native-Ansicht: vorhandene Theme-Primitives, kompakter Farbverlauf, eigenes Zeitungssymbol, native Bedienelemente mit verständlichen Beschriftungen, umbruchfähige Filter und Meldungskarten, kein WebView.
- Kuratiertes Web-Code-Archiv (7 echte PRs); der vom Android-Paket ausdrücklich ausgeschlossene Spielinhalt entfällt vollständig. Daten sind ausdrücklich Merge-Daten, keine Freigabebelege für Android. Der Generator übernimmt vollständige zulässige Web-Archivblöcke; Drift-Test vergleicht deren Inhalt.
- Offizielle Mitteilungen ausschließlich lesend, mit dem bereits vorhandenen Supabase-Client und Postfach-Schema. Abfrage eingeschränkt auf aktuelles Konto, Typ feature_release, Absender NULL, höchstens 100 Zeilen. Sitzungsprüfung vor und nach dem Laden; abgelaufene, anonyme oder gewechselte Sitzung rendert keine Nachrichten. Epoch-Prüfung bei Abmeldung, Wechsel und Unmount. Der Parser filtert unzulässigen Text, Wiederholungen und fremde Einträge. Keine read_at-Änderung, keine Schreiboperation, keine Persistierung des Feeds, keine KI-Anfrage.
- Quellenlinks werden erst durch bewussten Tap als feste GitHub-PR-Links im Systembrowser geöffnet; keine Inhalte eingebettet.

## Integration und offene Abnahme

1. Shell/Library/Katalog verbunden: `Alo News` steht in der nativen App-Bibliothek, Suche/Spotlight und kann wie andere Apps in den Dock gelegt werden. Shell verwendet vorhandene Kontogeneration aus #1054; keine Änderung am Standard-Dock. Postfach-Shortcut öffnet die native Postfach-Seite.
2. `node news-check.mjs` prüft synthetische Daten und Besitzer; `render-check.cjs` prüft die JSX-Zweige 320/390, Dark/Light sowie Suche, Dock und Spotlight. Keine echte Sitzung.
3. Emulator 320/390 dp, Dark/Light, große Fonts, Tastatur mit Filter-Eingabe, TalkBack, kein horizontales Überlaufen. Test mit zwei synthetischen Konten, fehlender Verbindung und Sessionwechsel. Tatsächlicher Android-Download, visuelle 1:1-Parität und echter RLS-Test bleiben separate Freigaben.
4. Artikel-Recherche ist bewusst sichtbar als noch nicht verfügbar gekennzeichnet: `/native/mira` besitzt derzeit keinen expliziten kostenlos-verifizierten News-Modellvertrag oder strukturierten Quellennachweis. Nicht über normalen Mira-Endpunkt ersetzen. Erst einen dedizierten authentifizierten Native-News-Endpunkt mit serverseitig verbindlichem Free-Modell, begrenzter öffentlicher Themensuche, verifizierten Quellen, Stufen/Cancellation und Owner-Guard implementieren, anschließend echte native Recherche und Quellenansicht, Kopie und optional bewusste Notiz-Speicherung prüfen. Keine Gemini-Nutzung mit unbestätigter Kostenfreiheit. Saisonkalender ist ebenfalls nicht angebunden.
5. Native `sync-web.cjs` regeneriert das zulässige Web-Code-Archiv reproduzierbar und erhält das bestehende Paket-Ausschluss-Gate unverändert.

Dies ist ein integrierter Quellkandidat, kein publizierter oder auf einem Gerät abgenommener Android-Build.
