# Native Whiteboard – Teilparität

- Web-Referenz: `src/components/studio/Sketch.tsx` und `Notebook.tsx`. Gleiche 900 × 600 Zeichenfläche, dunkles Papier, fünf Stiftfarben, Strichbreiten 6/44, bis zu zwölf rücknehmbare Zeichenaktionen, Löschen, Titel und Notiz.
- Android: echtes Zeichnen per Berührung auf React Native SVG, Radierer auf unveränderlichem Papier, Richtungssteuerung als zugängliche Alternative, private lokale Skizzen, Wiederöffnen, Bearbeiten, Löschen und Rückgängig; kein WebView, kein Server, keine neuen Berechtigungen.
- Bewusst begrenzt: 60 Striche / 1.200 Punkte pro Skizze, bis zu 20 kurze Einträge innerhalb eines 10.000-Zeichen-Speicherbudgets. Bei Erreichen keine stillen Datenverluste; Draft bleibt erhalten. Der Speicher ist owner-scoped über Expo SecureStore, revisionsgeprüft und pro Besitzer serialisiert. Keine Produktionsdatenbank-Änderung.
- Lokal geprüft: Geometrie, Strichfolge/Radierer, Speichern, fremdes Konto und alte Revision abweisen, beschädigte Daten nicht überschreiben, Löschen und Wiederherstellen. UI-Harness 320/390/768 dp in beiden Themes mit tatsächlichen Responder-Events, Undo, Speichern, Kontowechsel.
- Offen: tatsächliches Zeichnen auf S24 Ultra/S Pen, Emulator-Screenshot-Vergleich, Bilddatei-Export, große Skizzen, exakte Tastatursteuerung wie im Web, Wiederherstellen verworfener Entwürfe. **Teilfunktion**, nicht 1:1 abgenommen.
