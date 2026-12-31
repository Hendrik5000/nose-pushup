# Öffentliche Profilfreigaben speichern und jederzeit widerrufen

Im eigenständigen Alo-Supabase-Projekt waren direkte UPDATE-Rechte auf
`profiles.public_slug` und `profiles.public_enabled` nicht vorhanden.
Das bisherige Einstellungsformular verwendete noch genau diesen direkten
Schreibzugriff. Alle vorhandenen Profile waren bei der Metadatenprüfung privat;
es wurde keine Freigabe verändert.

- Die neue, kontogebundene RPC erlaubt ausschließlich die eigene Profiladresse
  und ausdrückliche Sichtbarkeitswahl, kein allgemeines Profil-UPDATE und keine
  XP-/Level-/Statistikänderung. Gast/anon und falsche erwartete Konto-ID werden
  abgewiesen. Die öffentliche RPC ist Invoker, der eng begrenzte Schreiber
  verbleibt im vorhandenen privaten Schema.
- Adressen sind serverseitig kanonisch geprüft und reserviert, auch bei
  konkurrierenden Anfragen und älteren Groß-/Kleinschreibungsvarianten.
- Abschalten ist immer möglich, unabhängig von fehlerhaften oder ungespeicherten
  Adressen. Ein Widerruf ändert nicht automatisch die gespeicherte Adresse.
- Die Oberfläche zeigt den bestätigten Zustand; Einladungs-/Profil-Links
  verwenden die gespeicherte, nicht die ungespeicherte Eingabe. Konto-Epochen
  verhindern überholte Bestätigungen.

Isolierte Postgres-Rollentests mit synthetischen Konten bestanden.
Browserprüfung mit ungültiger Eingabe beim Widerruf vorbereitet; vollständige
CI, reviewed Produktivmigration und Veröffentlichung stehen noch aus.
