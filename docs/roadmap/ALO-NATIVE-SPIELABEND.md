# WT-13 – Spielabend auf Android

Android verwendet exakt den reinen Web-Export `scoreboard` aus
`src/lib/studio.ts` (durch den vorhandenen Sync-Check geprüft).
Die native Bibliothek öffnet den eigenständigen Dialog mit zwei bis zwölf
Teilnehmenden, Runden inklusive negativer ganzer Punkte, sortiertem
Gesamtstand, Rücknahme der letzten Runde und wiederherstellbarer Löschung.

- Lokale verschlüsselte Gerätespeicherung pro Konto über vorhandene
  serialisierte Tool-Speicherung, mit expliziter Sitzungsprüfung und Vergleich
  des erwarteten Spielstands vor Änderungen. Keine Datenbankmigration.
- Begrenzung auf zehn Partien, 40 Runden pro Partie und die gemeinsame
  Speichergrenze. Ungültige/doppelte Namen, Punkte und beschädigte Daten
  werden nicht überschrieben; keine XP, Ranglisten oder KI-Anfragen.
- Mira und Spotlight öffnen bei ausdrücklich passender lokaler Anfrage eine
  echte Spielabend-Aktion; keine automatischen Einträge oder externen
  Aktionen. Der Kontowechsel entwertet den alten Dialog.
- Lokale JSX- und Speicherprüfungen umfassen Erstellung, negative Punkte,
  Rücknahme, Löschen/Rückgängig, veraltete Partien, getrennte Konten und
  320/390/768 dp in beiden Themes. Die Web-Punkteberechnung ist bytegleich.

Noch offen: echte Android-/Web-Bild- und Bedienabnahme, reale Geräteprüfung und
eventuelle geräteübergreifende Synchronisierung. Die Web-Funktion ist ebenfalls
gerätelokal; dieses Paket übernimmt keine vorhandenen Web-Partien.
