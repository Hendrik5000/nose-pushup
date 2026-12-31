# Persönliche Farbwelt-Favoriten

Die bisher geräteweite Favoritenliste erhält eine kontogebundene Einstellung mit den exakt 14 vorhandenen Paletten-IDs. Alte unzugeordnete Favoriten werden nicht automatisch einem Konto zugeschrieben. Wer sie bewusst übernehmen möchte, kann das im Farbwelt-Menü tun; die bisherige Liste bleibt unangetastet.

- Nur Farbwelt-Favoriten werden übertragen, keine gewählte Akzentfarbe, Farbmodus, Geräte-Einstellungen, Zugangsdaten oder andere Profile.
- Die leere Liste ist eine echte neue Einstellung, eine fehlende Liste hingegen keine Löschung.
- Gäste speichern nur lokal. Der bestehende Konto-Epoch, die RLS-Regeln und die revisionsgebundenen Schreibvorgänge bleiben wirksam.
- Konflikte werden angezeigt. Eine Übernahme der Kontoliste sichert vorher die lokale Liste; Wiederherstellung ist möglich.

Isolierte Tests prüfen Allowlist, Altgeräte-Daten, Konto-A/B, Revisionen, Gast/Anon und die bisherige Datenbankstruktur. Die Browser-Fixture prüft die ausdrückliche Altgeräte-Übernahme.
