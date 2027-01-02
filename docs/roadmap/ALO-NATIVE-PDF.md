# Native PDF-Studio (Teilfunktion)

- Android: echte System-Dateiauswahl ausschließlich für PDF und expliziter Speichern-Dialog (Storage Access Framework), ohne neue allgemeine Speicherberechtigung. Alo erhält nur das ausgewählte Dokument und speichert nur in das bewusst gewählte Ziel. Ein externer Dokumentanbieter kann seinen eigenen Speicher verwenden.
- Dieselbe gepinnte pdf-lib-Version wie im Web: mehrere Quellen, Originalseiten mitsamt Vektor-/Textinhalt kopieren, neu anordnen, drehen und entfernen. Kein Screenshot-/Bild-Ersatz, kein Upload durch Alo, keine KI-Anfrage.
- Pro Quelldatei maximal 4 MB, zusammen 8 MB, 60 Seiten, Ausgabe höchstens 6 MB. Passwortgeschützte und ungültige PDFs werden abgewiesen. Nicht gespeicherte Entwürfe bestehen nur im Speicher der geöffneten Werkzeugansicht; ein Kontowechsel oder Schließen verwirft den Entwurf und sperrt veraltete Auswahlen.
- Die Dateiauswahl und das Exportziel werden ausdrücklich vom Nutzer gewählt. Bei Abbruch während eines laufenden Schreibens ist eine unvollständige Zieldatei möglich; es gibt keine Erfolgsmeldung.
- Die isolierte Emulator-App enthält absichtlich nur eine deaktivierte SAF-Schnittstelle; Hash-Prüfungen verhindern das versehentliche Einschleusen der Produktionsbrücke.
- Synthetische echte PDF-Dateien prüfen Reihenfolge, Seitenmaße, Drehung, Inhalte, Entfernen, Grenzen, Abbruch, Besitzerwechsel und tatsächlichen Exportabruf. Native UI-Quelltests prüfen 320/390/768 dp in beiden Themes.
- Offen: echte Android-Dateiauswahl/Export auf Gerät, Vorschaubilder und vollständiger visueller Vergleich mit Web; kein Cloud-Sync, keine PDF-Signatur oder Passwortentschlüsselung, kein Anspruch auf 1:1.
