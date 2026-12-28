# Entwurf: Obergrenze für Plank-XP (nicht aktiviert)

**Befund (28.12.2026, isoliert nachgestellt):** `on_workout_inserted()` vergibt bei `plank` einen XP je Sekunde aus `duration_ms`. Die Spalte hat keine Obergrenze, und angemeldete Nutzer dürfen eigene Trainings direkt speichern. Ein einziger Eintrag mit `duration_ms = 1000000000000` ergibt in einer lokalen Testdatenbank 1.000.000.000 XP. Liegestütze und andere Übungen sind dagegen auf 1.000 Wiederholungen je Eintrag begrenzt.

**Entwurf:** `draft.sql` lässt für neue Plank-Einträge höchstens 60 Minuten zu. Dieselbe Grenze benutzt der Mira-Coach beim Eintragen bereits. `NOT VALID` prüft vorhandene Zeilen nicht; gespeicherte Trainings, XP und Rekorde bleiben unverändert. Nachweis: `tests/plank-xp-limit.test.ts`.

**Grenzen:** Die Regel verhindert keine erfundenen, aber plausiblen Trainings und keine vielen Einträge hintereinander. Persönliche XP bleiben Selbstauskunft; geprüfte Wertungen gehören in `verified_season_entries` (PR #897).

**Vor einer Aktivierung nötig:** Freigabe durch Hendrik, Entscheidung über die Höhe der Grenze, eigene Migration mit neuem Zeitstempel. Dieser Ordner wird von Supabase nicht ausgeführt.
