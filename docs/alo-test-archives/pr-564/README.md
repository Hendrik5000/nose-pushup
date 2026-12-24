# Archivierter Testentwurf: PR #564

Dieser Ordner ist ein **inaktives Archiv** des bisherigen Testentwurfs (Neonhain: private Multiplayer-Räume für die Testumgebung). Die ursprüngliche Fassung bleibt in der Git-Historie des PRs (Commit `2cadb7aae021a2c977940353f582560004fdf889`) erhalten. Die archivierten Dateien enden bewusst auf `.txt`; sie sind keine Migrationen, keine laufenden Tests und keine eingebundenen Komponenten.

## Sicherheitsgrenze

- Kein Produktiv-Schema, keine Berechtigungen, keine Kontodaten und keine App-Funktion werden in diesem PR aktiviert.
- Die notwendige Abnahme im vorhandenen isolierten Lovable-Testentwurf und eine gesonderte Freigabe zur Produktion bleiben offen.
- Alle bisherigen Test- und Freigabehinweise in den Originaldateien bleiben relevant. Nicht gegen die Produktivdatenbank ausführen.

## Archivierte Quellpfade

- `docs/NEONHAIN-MULTIPLAYER-STAGING.md` → `docs/NEONHAIN-MULTIPLAYER-STAGING.md.txt`
- `staging/neonhain-room.sql` → `staging/neonhain-room.sql.txt`
- `tests/neonhain-room-db.cjs` → `tests/neonhain-room-db.cjs.txt`
- `tests/neonhain-room-link.test.ts` → `tests/neonhain-room-link.test.ts.txt`
- `tests/neonhain-room-webgl.cjs` → `tests/neonhain-room-webgl.cjs.txt`

## Nicht in die Hauptversion übernommen

- `private-game-preview/neonhain-city-drive.html` — nur in der ursprünglichen PR-Historie.
- `src/components/NeonhainRoomPanel.tsx` — nur in der ursprünglichen PR-Historie.
- `src/lib/neonhain-room-api.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/neonhain-room-link.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/neonhain-room-protocol.ts` — nur in der ursprünglichen PR-Historie.
- `src/lib/neonhain-room.functions.ts` — nur in der ursprünglichen PR-Historie.
- `src/routes/_authenticated/games.tsx` — nur in der ursprünglichen PR-Historie.
