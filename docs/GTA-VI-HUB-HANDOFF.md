## Laufender Arbeitsnachweis – 2026-12-18 (GTA VI Hub)

| Assistent | Modell / Provider | Aufgabe | Status | Aktualisiert | Ergebnis / Dateien / Prüfungen / Commit |
| --------- | ----------------- | ------- | ------ | ------------ | --------------------------------------- |
| Vibe (Mistral) | GLM / Mistral (Vibe Work) | GTA VI Hub als neuer Standard-Startbildschirm von Alo: neue Route `/gta6` mit Dashboard, Garage, Missions-Checklisten, Kartenmarkierungen, Sammlungen, News und KI-Assistent; neue `gta6`-Sektion in `AloPageSidebar`; Client-Redirect von `/` auf `/gta6` (mit Opt-out); Fortschritt nur lokal (`localStorage`), keine Datenbankänderung. Inoffizielles Fan-Projekt ohne Rockstar-Assets. | Feature-Branch gepusht, PR offen; CI/Review/Merge ausstehend | 2026-12-18 | Branch `vibe/gta6-hub-20261218` (Basis `main` = `c1f2c412`). Lokale Prüfungen nicht ausführbar (kein Node/Workspace in dieser Umgebung): `npm test`, `tsc`, `lint`, `build` laufen in der Pflicht-CI des PR. Commits: `cc115942` (Register), `aabaf566` (Datenlayer + Tests), `c82d19d8` (Hub-UI), `9332cba0` (Route, Startbildschirm-Redirect, Sidebar, routeTree). Kein Push auf `main`, kein Publish. |

## 2026-12-28 · Echte Inhalte und neue Optik (Claude Code)

**Bereiche:** Start · Story · 100 % · Trophäen · Garage · Karte · Infos (`gta6-sections.ts`); der Assistent bleibt über Mira erreichbar.

**Inhalte** liegen als reine Daten in `src/lib/`: `gta6-story.ts` (92 Missionen, verpassbare Aufträge, Punkte ohne Rückweg), `gta6-completion.ts` (35 Punkte, Quellenliste), `gta6-trophies.ts` (55 Trophäen), `gta6-vehicles.ts` (230 Grundmodelle). Übernommen sind nur Namen und Zahlen; alle Beschreibungen sind eigene Worte. Quellen: PowerPyx, GTA Playbook, AlcastHQ (in der App unter „Infos“ verlinkt), Stand 28.12.2026.

**Fortschritt:** Das neue Feld `guide` im Spielstand hält erledigte Missionen, Zähler, Trophäen, gesehene Fahrzeuge und den Spoilerschalter (`gta6-guide.ts`). Fehlt es (alte Stände und Exporte), startet es leer. Eigene Missionen, Garage, Fotos, Geld und Markierungen bleiben; nur die fünf nie angefassten Beispielmissionen von früher fallen weg. `storyPercent` folgt den abgehakten Missionen, sobald die erste abgehakt ist.

**Spoilerschutz:** `isGta6MissionVisible` entscheidet für Listen, Hinweise und Miras Antworten gemeinsam. Neue Anzeigen müssen darüber gehen.

**Optik:** `LeonidaScene.tsx`, `LeonidaMap.tsx` und `VehicleArt.tsx` sind selbst gezeichnete SVG. Keine Logos, Bilder, Karten oder Texte von Rockstar Games einbauen. Alle Regeln in `hub.css` stehen unter `#gta-hub`, weil Alos allgemeine Regeln für `main`, Knöpfe und Felder sonst gewinnen. Bewegung nur als kurzer Auftritt.

**Tests:** `tests/gta6-*.test.ts`, `tests/browser/gta6.spec.ts` (Abläufe, 320/390/1280 px, hell/dunkel, Barrierefreiheit aller Bereiche).
