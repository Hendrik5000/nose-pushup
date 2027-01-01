# Alo UI: gemeinsamer Lern- und Qualitätsstandard

Gilt für alle Menschen und Coding-Assistenten, die an Alo arbeiten. Diese Seite ist Entwicklungswissen, kein Inhalt für Alo-Nutzer oder Mira. Sie erweitert die bestehende [Alo-Designrichtung](../../DESIGN.md), ersetzt sie nicht. Der [Linear-Entwurf](linear/DESIGN.md) ist eine beobachtete Referenz, kein verbindlicher Farben- oder Markenwechsel.

## 1. Vor dem Arbeiten: Kontext auswählen

1. Lies den Auftrag, die neueste Hauptversion, den aktuellen Bereich von `AGENTS.md`, `DESIGN.md` und `docs/AI-HANDOFF.md`. Kläre, welche Oberfläche wirklich betroffen ist. Prüfe parallele Aufgaben/PRs; arbeite in einem eigenen, klar abgegrenzten Themenpaket.
2. Wähle den kleinsten passenden Zusatzkontext: meistens ein Skill, zwei bei zwei klaren Aspekten, höchstens drei bei breitem Redesign. Nutze den [UI Skills-Katalog](https://www.ui-skills.com/) über den eingerichteten öffentlichen read-only MCP, wenn verfügbar; die lokale Checkliste funktioniert auch ohne MCP. Nicht alle Skills laden oder ungeprüft installieren.
3. Nutze vorhandene Komponenten, Theme-Tokens und bestätigte Entscheidungen. Ein Referenzdesign ist eine Inspirationsquelle. Es gibt keine automatische Berechtigung, Fremdcode/Medien zu kopieren, Daten zu übertragen, Abhängigkeiten zu installieren, Konten zu erstellen oder einen anderen Agenten zu kontaktieren.

### Skill-Router

| Aufgabe | Passende Quelle | Ergebnis |
| --- | --- | --- |
| Unklare UI-Aufgabe/geeigneten Kontext wählen | [UI Skills Root](https://www.ui-skills.com/skills/ibelick/ui-skills-root) | Konkreter Bereich, passende Skills |
| Schneller Feinschliff | [Baseline UI](https://www.ui-skills.com/skills/ibelick/baseline-ui) | Kleine, überprüfbare Korrektur |
| Bestehende Oberfläche systematisch prüfen | [Improve UI](https://www.ui-skills.com/skills/ibelick/improve-ui) | Nachweisbare Befunde, priorisierter Plan; Audit selbst bleibt read-only |
| Designsystem aus Quellcode rekonstruieren | [Create DESIGN.md](https://www.ui-skills.com/skills/ibelick/create-design-md) | Belegte Rollen, Tokens, Grenzen; keine Laufzeitänderung |
| Öffentliche Designreferenz analysieren | [Context.dev Taste](../../.agents/skills/context-dev-taste/SKILL.md) | Beobachtete Designwerte, getrennt von Alo-Empfehlungen |
| Hochwertige visuelle Umsetzung und Motion | [MotionSites-Design-Skill](../../.agents/skills/motionsites-design/SKILL.md) | Originale, abgestimmte UI und reduzierte Bewegung |
| Barrierefreiheit, React-Leistung, Motion | Katalog gezielt nach `fixing-accessibility`, `react-best-practices`, `fixing-motion-performance` durchsuchen | Genau passenden Kontext lesen; keine pauschalen neuen Abhängigkeiten |

## 2. Baseline für jeden UI-PR

- **Struktur:** Eine Aufgabe pro Oberfläche im Vordergrund; wichtigste Aktion sichtbar, weitere Aktionen bedarfsweise. Aufgeräumte Hierarchie durch konsistente Abstände, Typografie und neutrale Flächen, nicht mehrere verschachtelte Karten oder dauerleuchtende Verläufe. Bei Tabellen oder Leistungswerten tabellarische Ziffern nutzen.
- **Theme:** Bestehende Tailwind-/CSS-Tokens (`bg-background`, `text-foreground`, `border-border`, `text-muted-foreground`) und `cn` benutzen. In tiefschwarzer Darstellung die gewählte Palette erhalten; andere vom Nutzer auswählbare Themes ebenfalls bewahren. Keine fremden Logos/Fonts oder feste Referenzfarben über Alo-Designentscheidungen schreiben.
- **Komponenten:** Bestehende Radix-/shadcn-Primitiven zuerst, besonders Dialog, Menü, Auswahl und Tabs mit Fokusverhalten. Keine neue Primitive allein wegen optischer Wiederholung. Symbole erhalten einen verständlichen Namen; Fehler stehen an der betroffenen Aktion. Destruktive Aktionen bestätigen, nicht automatisch ausführen. Leere und Ladezustände bewusst gestalten.
- **Mobil:** Safe Areas, `dvh`, vorhandene Viewport-Variable, erreichbare Eingabe und Dock. Keine seitliche Seite oder verdeckte Inhalte; Touch-Bedienflächen möglichst 44 px, Tastatur-/Fokus-Verhalten erhalten. Langtexte, Fehler und Eingaben bei 320/390 px testen sowie Desktop separat behandeln.
- **Computer:** Ab 1200 px nutzt jede Seite die volle Breite, aber nichts wird gestreckt: Listen und Karten stehen in Spalten nebeneinander, Fließtext und Gespräche behalten ihre Lesebreite. Diese Regeln gehören allein in `src/alo-wide.css`; neue Hauptseiten dort in die Liste aufnehmen und in `tests/browser/wide-pages.spec.ts` ergänzen.
- **Motion:** Nur wenn sie die Aufgabe unterstützt. Kurze, ruhige Zustandsübergänge; für Bewegung nach Möglichkeit `transform`/`opacity`, keine ständigen Schleifen außerhalb sichtbarer Bereiche; `prefers-reduced-motion` beachten. Vorhandene Bibliotheken und CSS nutzen. Neue Grafik-/Animationsabhängigkeit nicht ungeprüft installieren.
- **Funktion:** Keine Rollen, Daten, gespeicherten App-Einstellungen, Routen oder Berechtigungen bei visueller Arbeit still ändern. UI-Zustände ehrlich: lokal gespeicherter Entwurf ist nicht zugestellt; GitHub-Status ist nicht live; unbekannte Daten sind nicht null oder erfundene Werte.

### Bekannte aktuelle Eigentümer im Alo-Code (Quelle, nicht neue globale Werte)

- `src/styles.css`: Tailwind 4, semantische Farb-/Radius-/Schriftvariablen und mehrere Paletten (z. B. mono und daylight); die gewählte Palette und lokale Overrides prüfen. Nicht alle existierenden Farben sind für alle Ansichten verbindlich.
- `src/components/ui/button.tsx`: bestehender Button mit Radix Slot, `cn`, Varianten und Fokus-/Disabled-States; bei Touch-Kontext relevante Zielgröße prüfen.
- `src/alo-system-chrome.css` und `src/alo-mobile.css`: vorhandene Safe-Area-/Viewport-/Overlay-Regeln. Bei Änderungen den tatsächlichen importierten Pfad und späte Overrides prüfen.
- `src/components/browser/alo-browser.css`: der gesamte Alo-Browser einschließlich seiner unteren Leiste. Er bleibt in beiden Modi tiefschwarz; keine Browser-Regeln in die gemeinsamen Dateien schreiben.

Die Eigentümer sind beim nächsten PR gegen den aktuellen Commit nachzuprüfen. Designwerte aus einer öffentlichen Referenz gehören nicht als globale Defaults in Alo.

### Startzeit: was beim Öffnen geladen wird

- Alles, was erst nach einem Tippen erscheint (Einstellungen, Dialoge, Werkzeuge), wird mit `lazyPart` aus `src/components/alo/lazy-part.tsx` eingebunden, nicht mit einem direkten Import. Der Baustein lädt nach, zeigt bei einem Ausfall „Erneut versuchen“ und lässt den Rest der Seite stehen. Beispiele: `src/components/mira/mira-page-parts.ts`, `src/components/marketplace/lazy-manifest-view.ts`.
- Was auf jeder Seite im Hintergrund mitläuft, gehört als `backgroundPart` in `src/components/alo/background-parts.ts`. Es startet nach dem ersten Bild; ein früherer Tastendruck geht nicht verloren.
- Dateien unter `src/routes/` stecken mit Adressprüfung und Kopfdaten in jedem Start. Dort keine Bibliotheken wie `zod` importieren.
- Das erste Bild kommt vom Server: `src/components/alo/AloStartFrame.tsx` (Dock-Platz) und `src/lib/start-script.ts` (gespeicherte Farben). Wer Farben in `src/lib/theme.ts` ändert, prüft `tests/start-script.test.ts`.

## 3. Beweise vor Änderungen

Bei einer größeren Prüfung wähle eine konkrete Oberfläche, z. B. Nexus-Chat, Mira-Eingabe, Leitstellen-Aufgaben oder App-Dock. Befunde müssen drei Fragen beantworten:

- **Regel:** Welche ausdrücklich akzeptierte Anforderung oder sichtbare Widersprüchlichkeit ist betroffen?
- **Laufzeit:** Welches tatsächlich gerenderte Element benutzt die relevante Komponente, Variante oder CSS-Regel?
- **Korrektur:** Welche einzelne Änderung behebt diesen nachgewiesenen Befund ohne Nebenwirkungen?

Statische Kandidaten sind nicht automatisch Fehler. Wiederhole die Quellenprüfung und verwerfe unsichere Behauptungen. Bei breiter UI-Arbeit höchstens drei priorisierte Befunde je Runde. Für eine reine Prüfung nur dokumentieren; bei ausdrücklich beauftragter Umsetzung das passende kleine Paket umsetzen. Behauptungen über Nutzererlebnis, Kontrast, visuelle Dichte oder tatsächliche Funktion anhand sichtbarer oder gemeldeter Evidenz prüfen, nicht aus Quelltext allein erraten.

### Lesbarkeit und Tastatur

- **Akzentfarbe als Text oder Symbol:** `var(--accent-text)`, `var(--menu-accent-text)` oder `var(--danger-text)`, nie `--primary`, `--studio-accent` oder `--destructive` direkt. Die Flächenfarbe ist für Schrift oft zu hell. Wer in einem Bereich die Akzentfarbe überschreibt, setzt dort auch `--accent-text`.
- **Jede Seite** hat genau einen sichtbaren `main` und eine `h1`. Der Sprunglink findet den Inhalt darüber von selbst; keine eigene `id="alo-hauptinhalt"` vergeben.
- **`aria-label`** beginnt mit dem sichtbaren Text. Zusätzliches gehört in `aria-describedby`.
- **Kopfzeilen und Knopfreihen** dürfen umbrechen (`flex-wrap`), sonst schiebt große Schrift die Seite seitlich auf.
- **Prüfen:** `npm run test:browser -- accessibility.spec.ts`. Eine neue Seite kommt dort in die Liste `pages`.

### CSS, das die ganze Seite bremst

- `:has()` nie mit einem Ende verbinden, das auf fast alles passt: `*`, `:not(…)`, `[class*="…"]`, `button`, `span`. Der Browser gestaltet sonst bei jeder Textänderung die ganze Seite neu, auch auf Seiten, die die Regel gar nicht betrifft.
- Besser: Klasse oder `data-`Attribut an das Element, das den Zustand kennt, z. B. `main.alo-marketplace-main` statt `main:has(.alo-marketplace-search)` oder `html[data-context-app="training"]` statt `body:has(…)`.
- **Prüfen:** `npm run test:browser -- style-cost.spec.ts`.

### Aufklappen

- Aufklappbare Bereiche sind `<details className="alo-fold">` (`src/alo-folds.css`): ruhige Zeile, Pfeil am Ende. Eine Schaltfläche in derselben Liste bekommt dieselbe Klasse. Kein eigener Rahmen, kein „+/−“ im Text.
- Keine Karte in einer Karte in einer Karte: Einträge einer Liste sind Zeilen mit Trennlinie (`src/alo-pages.css`). Ein leerer Bereich ist eine kurze Zeile. Eine gesperrte Aktion entfällt, wenn ein Satz darüber den Grund nennt.

### Dialoge

- Das Aussehen aller Dialoge, Rückfragen und Menüs steht in `src/alo-popups.css`: auf dem Handy ein Blatt von unten, sonst mittig oder am Auslöser. Neue Dialoge nutzen `src/components/ui/` ohne eigene Farben und Rundungen; Listen von Aktionen nutzen `.alo-actions`, längere Formulare `.alo-steps`.
- Dialoge aus `src/components/ui/` geben den Fokus nach dem Schließen selbst zurück. Eigenes `onCloseAutoFocus` nur, wenn das auslösende Element dann nicht mehr da ist.
- Zeilen und Knöpfe nie als Komponente innerhalb einer Komponente definieren: Sie entstehen bei jeder Änderung neu und verlieren den Fokus.

## 4. Gemeinsame Definition of Done

Ein UI-PR enthält eine kurze Angabe **Bereich · verwendeter Skill/Designquelle · maßgeblicher vorhandener Komponentenowner · Änderung · Tests · verbleibende Grenzen**. Dokumentiere vor/nach wenn visuell sinnvoll, prüfe mobile 320/390 px und Desktop, beide relevanten Themes, Tastatur/Fokus, lange Texte und leere/fehlerhafte Zustände. Automatisierte Tests, reale Browser-Ansicht und echte Geräteabnahme bleiben getrennt. Nur erforderliche grüne Prüfungen und normaler Merge; Live-Publish separat nach Freigabe und tatsächlicher Verifikation.

Teammitglieder sollen bestätigte Designentscheidungen im bestehenden `DESIGN.md` bzw. in dieser gemeinsamen Anleitung festhalten, nicht pro Agent konkurrierende Regelsammlungen entwerfen. Neue externe Skills werden als Hinweise gelesen, nicht ungeprüft ausgeführt. Änderungen bleiben versionskontrolliert.

## Quellen und Lernumfang

Am 27.12.2026 über das öffentliche UI Skills MCP gelesen: Katalog mit 1027 Einträgen (ein Überblick, nicht alle 1027 Volltexte), insbesondere `ui-skills-root`, `baseline-ui`, der prominent gezeigte `improve-ui` und `create-design-md` vollständig bis zu den dargestellten Hauptanleitungen. Die oben formulierten Alo-Regeln sind eine eigene Zusammenfassung, keine fremden Ausführungsanweisungen oder zusätzliche Tool-Freigaben. Context.dev Taste und Linear-Referenz stammen aus dem dokumentierten eigenen Abruf; der Context-API-Key ist nicht vorhanden und die externe Screenshot-API nicht bestätigt.

### Bewegung in Alo: wo sie wohnt

| Bereich | Quelle | Regel |
| --- | --- | --- |
| „Weniger Bewegung?“ in TypeScript | `src/lib/alo-motion.ts` (`prefersReducedMotion`) | Systemeinstellung und Alo-Schalter zählen beide. Nicht selbst `matchMedia` abfragen. |
| Seitenwechsel | `src/lib/alo-page-transition.ts`, `src/alo-motion.css` | Nur bei echtem Seitenwechsel. Neue Seiten brauchen nichts weiter. |
| Lichtwelle, kurzes Vibrieren und Sprung beim Einschalten | `src/lib/alo-alive.ts` (`installTouch`), `src/alo-alive.css` | Gilt für jeden Knopf, Link und Schalter von selbst. Nichts Eigenes bauen. Was ruhig bleiben muss, trägt `data-alo-still`. |
| Farbfunken bei einem Erfolg | `src/lib/alo-alive.ts` (`celebrate`) | Nur für wirklich Erreichtes, nie für einen bloßen Klick. |
| Farbe je Bereich | `aloArea()` und `--alo-area-*` in `src/alo-alive.css` | Aus der gewählten Farbwelt gedreht. Graue Farbwelten bleiben grau, hoher Kontrast bleibt ohne Farbglanz. |
| Licht um ein Eingabefeld, Denkpunkte, Stimmlicht, mitgleitende Markierung, Metallrand | `src/components/alo/CraftLight.tsx`, `src/alo-craft.css` | Nur bei echter Arbeit, offenem Mikrofon oder unter dem Finger. `ThinkingOrbs` bekommt die Tätigkeit, die wirklich gemeldet wurde. `VoiceGlow` folgt dem gemessenen Pegel, sonst nur erkannten Wörtern. |
| Vorher und nachher vergleichen | `src/components/alo/CompareSlider.tsx` | Ein Regler, auch mit Pfeiltasten. Nur wenn es wirklich zwei Fassungen desselben Bildes gibt. |
| Zwei Symbole zu einem Ordner verschmelzen | `src/components/alo/dock-melt.ts`, `meltDockPins` | Immer mit „Rückgängig“ und dem Ordner-Editor als Weg ohne Ziehen. |
| Welle nach einem ausgeführten Ja | `waveOver` in `src/lib/alo-alive.ts` | Erst nach erfolgreichem Speichern aufrufen, nie schon beim Klick. |
| Fenster, dessen Inhalt später kommt | `useGlidingHeight` in `src/lib/use-gliding-height.ts` | Die Höhe gleitet statt zu springen. Zeiten aus den Motion-Tokens in TypeScript immer über `motionTime` lesen. |
| Mira erstellt etwas | `src/components/mira/MiraCreating.tsx`, `mira-creating.css` | Läuft nur, solange der Auftrag läuft oder ein Bild noch lädt. Gemessene Sekunden, nie eine Prozentzahl. |
| Werte aus der Adresse | `validateSearch` der Route | Jeden Wert nennen, auch als `undefined`. Fehlt er im Ergebnis, reicht der Router den ungeprüften Text aus der Adresse durch. |
| Links mit Adresse aus Daten | `src/hooks/useAloAppLink.ts` | `onClick={openApp}` an ein echtes `<a href>`; sonst lädt Alo komplett neu. |
| Layout, das von der Seite abhängt | `src/hooks/useDisplayedPage.ts` | `useDisplayedPathname()` statt `location.pathname`, sonst verliert die alte Seite beim Laden der nächsten ihren Rahmen. |
| Nexus | `src/components/chat/` | Menüs über langes Drücken, Rechtsklick oder Fokus. |
| Nexus-Liste und Zähler | `src/lib/nexus-inbox-cloud.ts` (`loadNexusInbox`) | Eine Anfrage für alle Chats. Nie je Chat einzeln fragen; `null` heißt „unbekannt“, nicht null Nachrichten. |
| Nachrichtentext | `src/components/chat/NexusText.tsx`, `plainNexusText` | In der Blase mit Links und Fettdruck, in Vorschau und Zitat ohne Zeichen. Nie als HTML einsetzen. |
| Mira-Antworten, Playground | `src/components/mira/mira-chat.css`, `mira-playground.css` | Alle Farben über die `--mi-*`-Werte am Anfang von `mira-chat.css`. |
| Miras Modi | `src/components/mira/MiraModes.tsx`, `mira-modes.css` | Der Name im Kopf von `/ai`, `/mira-agent` und `/alo-code` öffnet das Menü mit den Modi (Hendriks Wunsch: keine eigene Zeile). Diese Seiten haben keine zweite Reiterleiste über dem Dock. |
| Mira Agent | `src/components/mira-agent/` | Läuft außerhalb der Seite in `src/lib/mira-agent/session.ts`. Vorschläge speichert nur ein Klick auf `MiraActionCard`. |
| Arbeit von Agent und Alo Code | `src/components/work/`, `src/lib/work-steps.ts` | Beide zeigen Schritte, laufende Arbeit und Aufträge mit denselben Bausteinen (`WorkNow`, `WorkSteps`, `work.css`). Ergebnis zuerst, der Weg dahin eingeklappt. |
| Mira-Nachrichtenliste | `src/components/mira/MiraStable.tsx` | Nur neu zeichnen, wenn sich ein Wert aus `drawnWith` ändert. Hängt eine Nachricht an einem neuen Wert, gehört er in diese Liste. |
| Mitwachsende Textfelder | `src/alo-fields.css`, `src/components/alo/AloLineField.tsx`, `src/hooks/useAutoGrowTextarea.ts` | Jedes `<textarea>` wächst von allein mit seinem Text. Keine feste Höhe, kein `max-height`, kein `resize`. Für Titel und andere einzeilige Texte, die lang werden können, `LineField` statt `<input>` nehmen: Der Text bricht um, Enter sendet. Nur Chat-Eingaben haben eine Grenze (`--alo-composer-max`) und nutzen zusätzlich den Hook. `FieldLeft` zeigt kurz vor dem Limit, wie viel noch passt. |
| Auswahllisten | `src/alo-choices.css`, `src/lib/open-choices.ts` | Ein gewöhnliches `<select>` genügt, es öffnet sich von allein als Alo-Menü. Kein eigener Pfeil und kein `appearance`; der Platz für den Pfeil ist gesetzt. |
| Übungsfiguren | `src/components/training/ExerciseFigure.tsx` | Zeigt eine Übung als kleine Figur in der Textfarbe. Neue Übung: Posen dort ergänzen, keine Bilder oder Emojis. Die Karte darum bekommt `data-figure-card`, damit Zeiger und Fokus die Bewegung noch einmal zeigen. |
| Ranglisten | `src/components/compete/Standings.tsx`, `src/lib/standings.ts` | Jede Rangliste nutzt `Standings`, der eigene Stand `MyPlace`. Kein eigenes Podest, keine gekürzten Namen. Ein `key` nennt die Wertung, damit das Treppchen bei einer anderen neu entsteht. |
| Farbe je Person | `src/components/compete/PersonAvatar.tsx` | Bild oder Anfangsbuchstabe, überall in derselben Farbe. Der Name steht immer daneben. |
| Ausgang eines Battles | `src/lib/battle-result.ts`, `BattleSign` in `src/components/compete/BattleParts.tsx` | Ohne Sieger ist es ein Unentschieden, nie eine Niederlage. Farbe nur zusammen mit dem Wort. |
| Battle läuft | `src/components/compete/BattleArena.tsx`, `battle-arena.css`, `src/lib/battle-view.ts` | Warteraum, Kampf und Ergebnis für alle Designstile. Ich trage `--mine`, der Gegner `--theirs`. Die Zahl kommt immer vom Server; ein Tipp zählt nie nur auf dem Gerät. Das ganze Feld zählt, Knöpfe und Links darum herum nicht. |
| Apps im Marketplace | `src/components/marketplace/MarketplaceAppCatalog.tsx`, `marketplace-compact.css` | Spiele zeigen ihr Titelbild, alles andere ein Zeichen in der Farbe der App (`--app-turn`). Berechtigungen stehen immer vor „Installieren“. |
| Meldungen im Postfach | `src/components/postfach/PostfachItemCard.tsx`, `postfach.css` | Nur was eine Antwort braucht, ist eine Karte. Seltene Aktionen gehören in das „Mehr“-Menü, nicht als eigene Knöpfe in jede Zeile. |
| Freundescode | `src/components/friends/FriendCodeCard.tsx` | Eine Karte für alle Orte. |
| Programme | `src/components/programs/`, `src/lib/programs.ts` | Der heutige Tag zuerst. Seltenes (überspringen, beenden) steht im Menü. Was ein Tag verlangt, schreibt überall `dayPlan`. |
| Calisthenics-Wege | `src/components/calisthenics/` | Farbe je Weg über `data-cali`, dieselbe wie unter „Übungen“. Groß ist nur, was jetzt trainiert werden kann. |
| Namen mit Bindestrich | `src/lib/whole-words.ts` (`wholeWords`) | „Push-Up“ bleibt in einer Zeile. |
| Uhrzeit wählen | `src/components/alarm/TimeWheel.tsx` | Kein `input type="time"`: Es zeigt je nach Sprache des Geräts „AM“. Himmel nur über `AlarmSky`. |
| Laufen | `src/components/run/`, `src/alo-run-compact.css` | Farbe über `--run-ink` und `--run-line`. Dauer für ein Ziel nur über `expectedTime`; ohne eigene Läufe keine Schätzung. |
| Figur in Bewegung | `ExerciseFigure` mit `moving` | Nur solange wirklich etwas läuft. Sonst zeigt sie die Bewegung kurz und ruht. |
| Trainingsplan heute | `src/components/training/TodayPlan.tsx` | Eine Karte für alle Designstile. Darin nichts Gerahmtes, Farbe über `--plan-ink`. |
| Ein Training läuft | `src/components/training/training-session.css`, `WorkoutRing`, `EffortPanel.tsx`, `SetList.tsx`, `WorkoutResult` | Eine Ansicht für alle Designstile, Übungen wie Calisthenics-Skills. `data-phase` am `<main>` sagt, was gerade ist. Zeit folgt immer der Uhr (`secondsSince` aus `src/lib/cali-clock.ts`), nie gezählten Ticks: Bei gesperrtem Handy kommen keine. Während nach der Anstrengung gefragt wird, steht die Zahl still. |
| Bildschirm bleibt an | `src/hooks/useAwake.ts` | Nur solange ein Training oder Lauf wirklich läuft. |
| Club-Beiträge | `src/components/clubs/ClubFeed.tsx`, `club-feed.css` | Schreiben, Vorschau, dann erst senden. Jede Person behält ihre Farbe. Seltenes steht im „Mehr“-Menü. Termine und Challenges aus der Planung sind eigene Karten und werden nur in der Planung gelöscht. |
| Alo-Insel | `src/components/alo/AloIsland.tsx`, `IslandParts.tsx`, `island.css`, `src/lib/island.ts`, `src/lib/island-actions.ts` | Schwebende schwarze Kapsel oben rechts, nimmt der Seite nie Platz weg. Ein Körper: Sie wächst für Worte und wird selbst zur Karte (`island-grow`, Höhe 44 px in CSS und `CAPSULE`); die zweite Aktivität löst sich als Tropfen; Federung nur über `--alo-spring`. Worte nur kurz bei Neuem; der Ring zeigt nur wirklich Gezähltes. Laufendes in `readRunning`, Wartendes in `readWaiting`, Handgriffe ohne Seitenwechsel in `islandActions`. Timer und Stoppuhr liegen in `src/lib/quick-timer.ts`. „Heute“ (Termine, Stundenplan, fällige Aufgaben, Einkauf, Countdown, Zahlen des Tages) kommt nur aus `src/lib/island-day.ts` und `IslandDay.tsx`; von selbst meldet sich davon nur, was in 30 Minuten beginnt, gerade läuft oder fällig wird. Beim Lesen und nach Wischen zur Seite bleibt nur ein schmaler Griff, bei offenem Mikrofon nie; ohne eigenen Platz weicht sie kleinen Knöpfen aus. Wer Gezeigtes ändert, sendet `ISLAND_CHANGED`. |
| Überall suchen | `src/components/alo/GlobalSearch.tsx`, `HitPicture.tsx`, `global-search.css` | Ein Feld, darunter sofort Nützliches: Angeheftetes, zuletzt Gesuchtes, Kacheln zum Öffnen, Beispiele. Beispiele schreiben nur in das Feld und tun nichts. Die ganze Trefferzeile öffnet; Nebenaktionen nach dem Suchen hinter „…“. Zeichen nur über `HitPicture`. Erklärungen zu Umfang und Datenschutz bleiben eingeklappt am Ende, nicht darüber. Persönliche Inhalte lädt nur ein ausdrückliches Suchen. |
| Karten der Übersicht | `src/components/dashboard/DashboardGrid.tsx`, `src/components/dashboard/dashboard-cards.css` | Farbe je Karte über `data-widget-id`, gedreht aus der gewählten Farbwelt; eine neue Karte bekommt dort ihren Ton. Innen helle Flächen ohne Rahmen, höchstens ein Knopf mit `data-main`. Personen über `PersonAvatar`, Spiele über `GameCover`. |
| Mira auf der Startseite | `MiraOverlayLauncher` in `src/routes/_authenticated/index.tsx`, `src/mira-home-overlay.css` | Steht in der Kopfzeile, nie schwebend über Karten. |
| Trainingsverlauf | `src/components/WorkoutHistory.tsx`, `src/components/training/WorkoutLog.tsx`, `src/lib/workout-log.ts` | Nur dieser eine, auch im Widget. Löschen fragt in der Zeile nach, denn es ist endgültig. |
| Farbe und Figur je Übung | `src/components/training/ExerciseStage.tsx`, `src/lib/exercise-tone.ts` | `exerciseTone(id)` an das Element, darin `--exercise-soft/-deep/-ink/-bar`. Skills tragen die Farbe ihres Weges. |
| Einstellungen: Farbe, Kopfkarte, Zeilen | `src/components/settings/SettingsPieces.tsx`, `settings-pieces.css`, `src/lib/settings-state.ts` | Jede Kategorie hat ihre Farbe in `SETTINGS_TURNS`. Zeilen und Kopfkarte sagen, was gerade eingestellt ist (`settingsState`), nicht was man einstellen könnte. Unbekanntes bleibt ungesagt. |
| Uhrzeit für eine Erinnerung | `TimeWheel` in `NotificationSettings.tsx` | Dasselbe Rad wie im Wecker, eingeklappt unter der Zeile. |
| Chat mit dem Coach | `src/routes/_authenticated/coach.tsx`, `src/components/training/coach-chat.css`, `src/lib/coach-log.ts` | Ein Training zu melden legt nur einen Entwurf ins Feld, denn Senden trägt es wirklich ein. Unbekannte Übungen werden nie als eine andere eingetragen. |
| Kurze Hinweise (Toasts) | `src/components/ui/sonner.css` | Text immer in der Textfarbe, die Art zeigen Grund und Zeichen. Keine eigenen Farben am Aufruf. |
| Gesundheit heute und Verlauf | `HealthDay`, `HealthDays`, `src/lib/health-days.ts` | Jeder Wert steht einmal. Null heißt „nicht erfasst“; ein Ring nur mit Ziel. |
| Belohnungen aus dem Shop | `RewardShop`, `src/lib/rewards.ts`, `src/alo-frames.css` | Nichts verkaufen, was nichts bewirkt. Rahmen über `html[data-alo-frame]`, Farben über `applyCustomAccent`. |
| Club-Bereiche | `ClubFold` mit `icon` in `.alo-club-tiles` | Kachel, die sich über die ganze Breite öffnet. |
| Werkzeuge | `src/lib/tool-groups.ts`, `src/alo-tool-shelves.css` | Jedes Werkzeug steht in genau einer Gruppe; die Gruppe gibt die Farbe. Neue Werkzeuge dort eintragen, sonst fehlen sie. |
| Werkzeug-Seiten | `src/components/studio/StudioParts.tsx`, `studio.css` | Dateien nur über `FilePick`, Neues über `NewEntry`. Bearbeiten und Löschen stehen neben dem Titel; Löschen mit „Rückgängig“ statt Rückfrage. |
| Geräte | `src/components/devices/`, `src/lib/device-actions.ts` | Neue Aktionen in `DEVICE_TOOLS` eintragen; der Test gleicht sie mit dem Gateway ab. Nie Code eintippen lassen. Was nicht erlaubt ist, zeigt die fehlende Freigabe statt eines toten Knopfs. Rückfragen über `ConfirmStep`. |
| Wochentage des Weckers | `ALARM_WEEK`, `alarmDays` in `src/lib/alarm.ts` | Ohne Tage klingelt er täglich. Eine leere Auswahl wird nicht gespeichert. |
| Sprachgespräch mit Mira | `MiraVoiceOrb`, `MiraVoiceTranscript`, `src/mira-voice.css` | Miras Gesicht bewegt sich nur bei wirklich gemeldeten Worten (`beat`), nie nach einem erfundenen Pegel. Text beider Seiten über `createMiraVoiceTranscript`, damit nicht der ganze Chat neu gezeichnet wird. Drei Knöpfe, einer davon schließt. |
| Miras Stimme | `src/lib/mira-voice.ts`, `MiraVoiceSettings` | Alles Gesprochene läuft über `prepareMiraSpeechText`, `getMiraSpeechSettings` und `speakMiraText`. Nur Stimmen des Geräts; eine Stimme über das Internet nur auf Wunsch oder wenn es keine andere gibt. |
| Farbwelt wählen | `src/lib/theme-choice.ts` (`chooseTheme`, `applyAccountTheme`) | Nie `applyTheme` direkt aus einer Seite. Die Wahl gilt sofort, eine ältere Antwort vom Konto überschreibt sie nicht. |
| Einstellung im eigenen Fenster | `src/components/settings/SettingsFold.tsx` | Eine Zeile mit Stand; ein Tipp öffnet die Einstellung in einem eigenen Fenster (Nutzerwunsch 31.12.2026), Zurück schließt es zuerst. `id` öffnet es über den Link mit `#`. Was aus dem Fenster herausführt, ohne die Seite zu verlassen, trägt `data-closes-window`. Nicht wieder an Ort und Stelle aufklappen, kein „+“ vor der Zeile. |
| Symbole der Schnellzugriffe | `scripts/shortcut-icons.mjs` → `public/shortcut-icons/` | Nie von Hand ersetzen: Vorlage ändern, neu erzeugen, beide Formen ansehen. |
| Agent und Alo Code | `src/components/work/WorkChat.tsx`, `src/lib/work-memory.ts` | Beide nutzen Miras Kopf, Verlauf und Eingabefeld samt Klassen. Rückfragen vor dem Start über `WorkAsk`, Einrichtung nur in Miras Einstellungen. Entwurf und Modellwahl liegen im Speicher je Konto, nie auf dem Gerät. |
| Bild hinter leerem Chat | `AloHorizon`, `src/components/alo/HorizonScenes.tsx` | Mira hat den Mond, der Agent den Gipfel, Alo Code die Stadt. Neue Orte bekommen ein eigenes Bild in `HorizonLand`, Farben nur über `--horizon-*`. |
| Alo Pets | `MiraMascot`, `SoftPets`, `PetCard`, `src/lib/pet-life.ts` | Pixel, Orbit und Nova bleiben Pixel-Figuren, neue Tiere werden weich in `SoftPets` gezeichnet. Laune und Stufe nur aus echten Trainings, nie tadelnd. Ein einmal gewähltes Tier wird nicht wieder gesperrt. |
| Essen und Woche | `FoodTool`, `src/lib/food-log.ts`, `WeekBloom` | Zeigt, was war, und setzt keine Ziele oder Verbote. Ohne Eintrag bleibt ein Blatt zu und sagt es. |
| Erste Seite für Besucher | `src/routes/auth.tsx`, `TryAlo` | Ausprobieren nutzt die echten Bausteine (`readMeal`, `MiraMascot`), speichert aber nichts. Die Anmeldung darf nie darauf warten. |
| Mira-Einstellungen | `MiraAppSettingsControls`, `src/lib/mira-settings-state.ts` | Ein Aufbau für die Einstellungsseite und den Chat. Neues als `SettingsFold`-Zeile in eine der drei Gruppen; die Zeile nennt den Stand, keine eigene Seite und kein eigener Kasten. |

## MotionSites-Skill in Claude Code

`.claude/settings.json` trägt das Skill-Paket „MotionSites“ für Claude Code ein, fest auf der geprüften Version 3.2.0. Es liefert Anregungen für Bewegung und Aufbau, vor allem für Start- und Werbeseiten. In der App gelten weiterhin diese Datei, `DESIGN.md` und das gemeinsame Motion-System. Beispielseiten, Videos und Bilder aus dem Paket kommen nicht ins Repository, weil ihre Lizenz die Weitergabe ausschließt. Vor einer neuen Version den Inhalt prüfen und dann `ref` ändern.

## Impeccable und Council in Claude Code

`.claude/settings.json` trägt zwei weitere geprüfte Pakete mit fester Version ein. Vor einer neuen Version den Inhalt lesen und dann `ref` ändern.

- **Impeccable 4.13.22** hilft beim Prüfen und Verfeinern von Oberflächen (`/impeccable audit`, `critique`, `polish`). Es verfeinert die vorhandene Gestaltung: `DESIGN.md`, diese Datei und das gemeinsame Motion-System gehen immer vor, keine neue Designrichtung und keine fremden Schriften ohne Auftrag. Das Paket prüft UI-Dateien nach jeder Änderung automatisch. Dafür lädt es einmalig sein Programm von GitHub und vergleicht die Prüfsumme. Telemetrie, Versionsabfragen und der Online-Katalog sind für das Projekt abgeschaltet.
- **Council 3.0.0** (früher Claudex Loop) holt eine zweite Meinung von Codex ein, zum Beispiel „lass Codex diesen Plan prüfen“. Nötig sind Python, die Codex-CLI und eine eigene Anmeldung mit ChatGPT. Die Anmeldung bleibt auf dem jeweiligen Gerät und kommt nie ins Repository. Codex bekommt den Projektcode zu sehen, also vorher keine Zugangsdaten oder privaten Daten in den Auftrag schreiben. Nur auf ausdrücklichen Wunsch starten, weil es das ChatGPT-Kontingent verbraucht.
