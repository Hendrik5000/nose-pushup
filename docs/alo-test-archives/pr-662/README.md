# Archivierter Testentwurf: PR #662

Dieser Ordner ist ein **inaktives Archiv** des bisherigen Testentwurfs (Security-Entwurf: private Clubdaten und freiwillige Liga-Teilnahme). Die ursprüngliche Fassung bleibt in der Git-Historie des PRs (Commit `518e875c21c3f4a42df8d4717d19c3d2c0b6eb05`) erhalten. Die archivierten Dateien enden bewusst auf `.txt`; sie sind keine Migrationen, keine laufenden Tests und keine eingebundenen Komponenten.

## Sicherheitsgrenze

- Kein Produktiv-Schema, keine Berechtigungen, keine Kontodaten und keine App-Funktion werden in diesem PR aktiviert.
- Die notwendige Abnahme im vorhandenen isolierten Lovable-Testentwurf und eine gesonderte Freigabe zur Produktion bleiben offen.
- Alle bisherigen Test- und Freigabehinweise in den Originaldateien bleiben relevant. Nicht gegen die Produktivdatenbank ausführen.

## Archivierte Quellpfade

- `docs/security/club-league-privacy/CONSENT-UI.md` → `docs/security/club-league-privacy/CONSENT-UI.md.txt`
- `docs/security/club-league-privacy/ClubLeagueConsent.tsx` → `docs/security/club-league-privacy/ClubLeagueConsent.tsx.txt`
- `docs/security/club-league-privacy/README.md` → `docs/security/club-league-privacy/README.md.txt`
- `docs/security/club-league-privacy/club-consent.css` → `docs/security/club-league-privacy/club-consent.css.txt`
- `docs/security/club-league-privacy/club_consent_read_candidate.sql` → `docs/security/club-league-privacy/club_consent_read_candidate.sql.txt`
- `docs/security/club-league-privacy/club_consent_read_test.mjs` → `docs/security/club-league-privacy/club_consent_read_test.mjs.txt`
- `docs/security/club-league-privacy/club_privacy_candidate.sql` → `docs/security/club-league-privacy/club_privacy_candidate.sql.txt`
- `docs/security/club-league-privacy/consent-port.test.ts` → `docs/security/club-league-privacy/consent-port.test.ts.txt`
- `docs/security/club-league-privacy/consent-port.ts` → `docs/security/club-league-privacy/consent-port.ts.txt`
- `docs/security/club-league-privacy/fixture.tsx` → `docs/security/club-league-privacy/fixture.tsx.txt`
- `docs/security/club-league-privacy/test.mjs` → `docs/security/club-league-privacy/test.mjs.txt`

## Nicht in die Hauptversion übernommen

- Keine aktiven Produktionspfade im ursprünglichen Entwurf.
