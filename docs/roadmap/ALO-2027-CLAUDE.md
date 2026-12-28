# ALO 2027 – Arbeitsauftrag Claude

Design, Motion, UX und Spiele. 69 eindeutig zugewiesene Punkte. Status zunächst offen/Abgleich; Änderungen nur in diesem Arbeitsbranch. Herausgeber: Jarvis im Auftrag von Hendrik, keine Behauptung, dass Claude die Arbeit bereits übernommen hat.

## Start
ALO-001–017 zunächst mit #908 abgleichen; #909/#910/#911 integrieren und Grafikwahl erhalten. Gemeinsames Motion-System, keine parallele Änderung an Mira-Aktionslogik.

# Arbeitsauftrag und Zuständigkeiten

Ziel: Alo als persönliches digitales Zuhause, bestehendes Design bewahren. Hendriks Masterplan vom 28.12.2026, 200 eigenständige Aufträge. Drei große **Entwurfs-PRs**, jeweils ein dedizierter Branch und eine zuständige KI; keine Überschreibung fremder Arbeit. Bestehende PRs #908–#912 werden zuerst normal integriert; Sicherheitsmigrationen getrennt vorbereiten und produktiv nur nach eigener Freigabe. Die drei Pakete sind keine Freigabe zur Produktion.

| Verantwortlich | Aufträge | Schwerpunkt |
|---|---:|---|
| J – Jarvis | 67 | Architektur, Integration, Produktlogik, Merge-Prüfung |
| C – Claude | 69 | Design, Motion, UX, Oberflächen, Spiele |
| X – Codex | 64 | Backend, Sicherheit, Datenintegrität, technische Qualität |

Status: Offen / In Arbeit / Blockiert / Implementiert / Getestet / PR offen / Gemergt / Live geprüft. Kein Häkchen ohne Nachweis. Die Statusaufnahme vorhandener Funktionen läuft, daher bedeuten die offenen Zeilen nicht, dass die Funktion zwangsläufig neu ist.

**Reihenfolge:** 001–020,191–192,197; 021–040,193–194; 041–060,195–196; 061–080; 081–100; 121–140; 101–120; 141–160; 161–180; 181–190,198–200.

**Motion:** Tap 80–140 ms; Icon 150–220; Dock 180–260; Menü 180–240; Seite 240–320; App 280–380; Fortschritt 450–750; Ringe 600–900; Level 800–1400; Jahresrückblick pausier-/überspringbar. Gemeinsame Tokens, transform/opacity bevorzugen, 60 FPS auf geeigneten Referenzgeräten als Ziel, keine unsichtbaren Dauereffekte, reduzierte Bewegung respektieren, nichts blockiert Eingabe. #908 zuerst integrieren und bewerten.

**Abnahme:** 320/390 px, Tablet/Desktop, beide Farbschemata, Bildschirmtastatur, reduzierte Bewegung, Tastatur/Screenreader, leere und gefüllte Konten, Netzprobleme, Kontowechsel/Sitzungsablauf, Zugriff zweites Testkonto, wiederholte/konkurrierende Aktionen, Erhalt vorhandener Daten; vollständige Web-, Android-, Browser-CI. Keine neuen kostenpflichtigen Dienste oder automatischen kostenpflichtigen KI-Aufrufe; keine Produktionsmigration oder Veröffentlichung ohne erforderliche Freigabe. Bestehende Leistungen erhalten. #902 bleibt als dokumentierte Admin-Ausnahme unverändert; offene verifizierte Sicherheitsbefunde weiter prüfen. #897 Migration separat verifizieren.

**Laufende PRs:** #908 Health/Motion (001,008–010,121–122,124); #909 Neonhain (184); #910 Darts (185); #911 GTA Hub; #912 Stockfish (186). Nur Teilnachweise, keine automatische Abnahme. #912 Node-Regression reproduziert, Testkorrektur lokal 5/5 bestanden, neuer Commit in CI. Erst nach tatsächlichen Tests Status aktualisieren.

## Eigene Aufgaben
- [ ] **ALO-001 – Einheitliches Motion-System**: Alle Kernbereiche verwenden gemeinsame Animationswerte.
- [ ] **ALO-002 – App-Öffnungsanimation**: Apps öffnen sich sichtbar aus ihrem Icon.
- [ ] **ALO-003 – App-Schließanimation**: Ansicht kehrt flüssig zum Ausgangspunkt zurück.
- [ ] **ALO-004 – Dock-Animationen**: Aktive Symbole reagieren weich ohne Layoutsprünge.
- [ ] **ALO-005 – Dynamische Seitenübergänge**: Vorwärts- und Rückwärtsnavigation visuell unterscheidbar.
- [ ] **ALO-006 – Federnde Buttons**: Unmittelbare Berührungsreaktion.
- [ ] **ALO-007 – Interaktive Karten**: Dezente Druckreaktion ohne Inhaltsverschiebung.
- [ ] **ALO-008 – Animierte Zahlen**: XP, Schritte und Statistiken interpolieren.
- [ ] **ALO-009 – Dynamische Fortschrittsbalken**: Vom vorherigen zum aktuellen Wert wachsen.
- [ ] **ALO-010 – Animierte Diagramme**: Flüssige, korrekt beschriftete Datenreihen.
- [ ] **ALO-011 – Hochwertige Ladezustände**: Platzhalter entsprechen späterem Inhalt.
- [ ] **ALO-012 – Animierte Kontextmenüs**: Erscheinen am auslösenden Element.
- [ ] **ALO-013 – Flüssige Dialoge**: Öffnen, Schließen und Abbrechen ohne Flackern.
- [ ] **ALO-014 – Gesten für Unterseiten**: Zurückwischen konfliktfrei mit horizontalen Inhalten.
- [ ] **ALO-015 – Dynamische Benachrichtigungen**: Ruhig, verdecken wichtige Aktionen nicht.
- [ ] **ALO-016 – Erfolgsanimationen**: Einmaliges dezentes Feedback bei Zielerreichung.
- [ ] **ALO-017 – Haptisches Feedback**: Unterstützte Geräte reagieren passend.
- [ ] **ALO-022 – Dynamische Begrüßung**: Tageszeit und Nutzerpräferenz.
- [ ] **ALO-024 – Zuletzt verwendete Apps**: Direkt wieder öffnen.
- [ ] **ALO-026 – Größenänderbare Widgets**: Größe und Inhalt ohne Abschneiden.
- [ ] **ALO-027 – Interaktive Widgets**: Aufgaben und Ziele direkt bedienbar.
- [ ] **ALO-028 – Widget-Stapel**: Mehrere Widgets teilen Platz, wechselbar.
- [ ] **ALO-029 – Animierte App-Ordner**: Öffnen aus Position im Raster.
- [ ] **ALO-031 – Morgenmodus**: Wählbare Tagesstart-Ansicht.
- [ ] **ALO-032 – Abendmodus**: Tagesabschluss, Schlaf und offene Aufgaben.
- [ ] **ALO-033 – Trainingsmodus**: Relevante Apps und Aktionen erhalten Vorrang.
- [ ] **ALO-035 – Universelle Schnellaktionen**: Häufige Aktionen per langem Drücken.
- [ ] **ALO-045 – Gesprächsordner**: Chats nach Themen organisieren.
- [ ] **ALO-046 – Angeheftete Unterhaltungen**: Wichtige Chats oben erreichbar.
- [ ] **ALO-050 – Sprachaktivitätsanimation**: Reagiert sichtbar auf tatsächliche Spracheingaben.
- [ ] **ALO-053 – Bearbeitbare Prompts**: Eingaben korrigieren und erneut absenden.
- [ ] **ALO-072 – Aktionsvorschau**: Änderungen vollständig vor Bestätigung sichtbar.
- [ ] **ALO-078 – Mira-Schnellzugriff**: Aus jeder freigegebenen App öffnen.
- [ ] **ALO-079 – Schwebender Mira-Dialog**: Aktueller App-Zustand bleibt erhalten.
- [ ] **ALO-081 – Animierte Nachrichtenblasen**: Neue Nachrichten ohne Scrollsprünge.
- [ ] **ALO-083 – Antworten mit Zitat**: Antippen führt zur ursprünglichen Nachricht.
- [ ] **ALO-087 – Animierte Audiowellen**: Tatsächliche Aufnahme und Wiedergabe abbilden.
- [ ] **ALO-092 – Chat-Hintergründe**: Eigene Einstellungen kontogebunden.
- [ ] **ALO-101 – Erweiterte Freundesprofile**: Freigegebene Interessen und Aktivitäten.
- [ ] **ALO-102 – Individuelle Profilbanner**: Auswählen und wieder entfernen.
- [ ] **ALO-103 – Animierte Profilrahmen**: Optional dezent auf Interaktionen reagieren.
- [ ] **ALO-107 – Gegenseitige Motivation**: Kurze Reaktionen unter persönlichen Benachrichtigungsregeln.
- [ ] **ALO-111 – Freundschaftsjubiläen**: Tatsächliche Meilensteine optional anzeigen.
- [ ] **ALO-121 – Animierte Gesundheitsringe**: Echte Tageswerte und persönliche Ziele.
- [ ] **ALO-122 – Interaktives Wasserglas**: Füllstand folgt protokollierter Trinkmenge.
- [ ] **ALO-123 – Gesundheits-Zeitstrahl**: Messungen und Aktivitäten zeitlich nachvollziehbar.
- [ ] **ALO-127 – Muskelgruppenvisualisierung**: Trainierte Gruppen anhand vorhandener Übungen hervorheben.
- [ ] **ALO-129 – Trainingsplan-Editor**: Übungen ohne Datenverlust sortieren und austauschen.
- [ ] **ALO-131 – Animierte Pausentimer**: Zeit und verbleibende Pause auch beim App-Wechsel korrekt.
- [ ] **ALO-132 – Trainings-Liveansicht**: Satz, Wiederholungen und Pause jederzeit erreichbar.
- [ ] **ALO-135 – Trainingsvergleich**: Zwei Einheiten übersichtlich gegenüberstellen.
- [ ] **ALO-140 – Jahresrückblick Fitness**: Reale Daten exportierbar.
- [ ] **ALO-141 – Persönlicher Levelverlauf**: Fortschritt und Voraussetzungen nächstes Level.
- [ ] **ALO-142 – Animierte Levelaufstiege**: Genau einmal visualisieren.
- [ ] **ALO-143 – Erweiterte Erfolgsübersicht**: Kategorien und Fortschritt filterbar.
- [ ] **ALO-144 – Persönliche Trophäenvitrine**: Freigeschaltete Erfolge individuell präsentieren.
- [ ] **ALO-152 – Battle-Lobby**: Gegner, Modus und Bereitschaft vor Start.
- [ ] **ALO-154 – Battle-Ergebnisanimation**: Nur bestätigtes Endergebnis bestimmt Darstellung.
- [ ] **ALO-157 – Ranglistenfilter**: Freunde, Zeitraum, Disziplin getrennt.
- [ ] **ALO-162 – Animierte App-Vorschauen**: Tatsächliche Funktionen zeigen.
- [ ] **ALO-169 – Visueller Mini-App-Editor**: Unterstützte Bausteine ohne Programmierung anordnen.
- [ ] **ALO-172 – Eigene App-Icons**: Symbole und Farben persönlicher Apps wählen.
- [ ] **ALO-179 – Persönliches Reisetagebuch**: Freiwillig Orte, Bilder, Erinnerungen zusammenführen.
- [ ] **ALO-181 – Einheitliche Spielebibliothek**: Favoriten, zuletzt gespielt und verfügbare Spiele getrennt.
- [ ] **ALO-183 – Neonhain weiterentwickeln**: Neue eigenständige Aktivitäten in vorhandener Welt.
- [ ] **ALO-184 – Neonhain-Leistungsoptimierung**: Messungen: weniger Ressourcen bei erhaltener Darstellung.
- [ ] **ALO-185 – Dart-Duell erweitern**: Optionale 3D-Wurfsteuerung und bestehende Eingaben gemeinsam.
- [ ] **ALO-189 – Universeller Spielmodus**: Vollbild, Ton, Steuerung und Beenden konsistent.
- [ ] **ALO-190 – Persönlicher Alo-Jahresrückblick**: Freigegebene Aktivitäten zu animiertem Rückblick.

## Integration
- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.
