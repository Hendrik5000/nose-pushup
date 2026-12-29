# ALO 2027 – Datenbankpaket (nicht aktiviert)

Der App-Code für die neuen Bereiche ist fertig. Solange dieses Paket nicht eingespielt ist, fragt Alo einmal je Besuch `alo_2027_features()` ab, bekommt keine Antwort und zeigt die Bereiche nicht an.

**Freigabe nur durch Hendrik.** Supabase führt diesen Ordner nicht aus.

| Punkt    | Was dadurch sichtbar wird                                                |
| -------- | ------------------------------------------------------------------------ |
| 085, 089 | Nachrichten für alle zurückziehen, PDF und Textdateien im Chat           |
| 093–096  | Tippen, Gelesen, Online (alles freiwillig), private Gruppen mit Rollen   |
| 109, 110 | Aktivitätsfeed, Sichtbarkeit je Training                                 |
| 113      | Private Clubs mit persönlichen Einladungen                               |
| 118–120  | Blockieren, Melden, „Sichtbarkeit & Kontakte“ im Sicherheitszentrum      |
| 138      | Herkunft je Gesundheitswert                                              |
| 147, 151 | Gemeinsame Challenges; Micro-Challenge-Fortschritt ohne neue XP bis unabhängig bestätigte Nachweisquelle vorhanden ist |
| 158      | XP-Verlauf ab dem Einspielen; Früheres erscheint nur als Anfangsstand    |
| 165, 174 | App-Bewertungen, geteilte Listen                                         |
| 182, 195 | Spielstände im Konto, Liste angemeldeter Geräte mit einzelnem Abmelden   |

## Einspielen

1. Datenbank sichern.
2. `verify.sql` ausführen und das Ergebnis aufheben. Es liest nur.
3. `draft.sql` als neue Migration mit eigenem Zeitstempel übernehmen und zuerst auf einer Testdatenbank einspielen. Fehlt eine erwartete Tabelle, bricht sie mit `ALO_2027_SCHEMA_MISMATCH` ab und ändert nichts.
4. `verify.sql` erneut ausführen. Ohne neue Aktivität dazwischen müssen alle Zeilen gleich sein (ALO-160).
5. Alo in einem neuen Tab öffnen; die Bereiche erscheinen.

## Was sich an Bestehendem ändert

- `clubs`, `messages`, `conversation_members` und `health_entries` bekommen je eine Spalte. Bisherige Werte bleiben.
- `join_club_by_code` lehnt private Clubs ab, `club_league` führt sie nicht auf.
- Der Chat-Speicher nimmt zusätzlich PDF und TXT bis 5 MB an.
- Jede XP-Änderung wird zusätzlich im XP-Verlauf vermerkt.

## Zurücknehmen

Am einfachsten wird nur `alo_2027_features()` entfernt: Alo blendet dann alles wieder aus, Daten bleiben erhalten. Private Clubs, Blockierungen und Gruppenrollen gelten in der Datenbank weiter. Ein vollständiger Rückbau löscht neue Inhalte und braucht eine eigene Freigabe.

## Geprüft

`tests/alo-2027-database.test.ts` spielt die Migrationen des Repositorys in eine lokale Datenbank ein und prüft das Paket darauf, auch mit fremden Konten. Zwei alte Migrationen ohne Schemaänderung laufen dort nicht und sind ausgelassen (Begründung in `tests/alo-2027-schema.ts`). **Nicht geprüft:** die echte Datenbank, echte Geräte, echte Dateiuploads.
