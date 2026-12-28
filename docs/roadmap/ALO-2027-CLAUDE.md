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
- [x] **ALO-002 – App-Öffnungsanimation**: Apps öffnen sich sichtbar aus ihrem Icon.
- [x] **ALO-003 – App-Schließanimation**: Ansicht kehrt flüssig zum Ausgangspunkt zurück.
- [ ] **ALO-004 – Dock-Animationen**: Aktive Symbole reagieren weich ohne Layoutsprünge.
- [x] **ALO-005 – Dynamische Seitenübergänge**: Vorwärts- und Rückwärtsnavigation visuell unterscheidbar.
- [ ] **ALO-006 – Federnde Buttons**: Unmittelbare Berührungsreaktion.
- [ ] **ALO-007 – Interaktive Karten**: Dezente Druckreaktion ohne Inhaltsverschiebung.
- [ ] **ALO-008 – Animierte Zahlen**: XP, Schritte und Statistiken interpolieren.
- [ ] **ALO-009 – Dynamische Fortschrittsbalken**: Vom vorherigen zum aktuellen Wert wachsen.
- [ ] **ALO-010 – Animierte Diagramme**: Flüssige, korrekt beschriftete Datenreihen.
- [ ] **ALO-011 – Hochwertige Ladezustände**: Platzhalter entsprechen späterem Inhalt.
- [ ] **ALO-012 – Animierte Kontextmenüs**: Erscheinen am auslösenden Element.
- [ ] **ALO-013 – Flüssige Dialoge**: Öffnen, Schließen und Abbrechen ohne Flackern.
- [x] **ALO-014 – Gesten für Unterseiten**: Zurückwischen konfliktfrei mit horizontalen Inhalten.
- [ ] **ALO-015 – Dynamische Benachrichtigungen**: Ruhig, verdecken wichtige Aktionen nicht.
- [ ] **ALO-016 – Erfolgsanimationen**: Einmaliges dezentes Feedback bei Zielerreichung.
- [ ] **ALO-017 – Haptisches Feedback**: Unterstützte Geräte reagieren passend.
- [x] **ALO-022 – Dynamische Begrüßung**: Tageszeit und Nutzerpräferenz.
- [x] **ALO-024 – Zuletzt verwendete Apps**: Direkt wieder öffnen.
- [ ] **ALO-026 – Größenänderbare Widgets**: Größe und Inhalt ohne Abschneiden.
- [ ] **ALO-027 – Interaktive Widgets**: Aufgaben und Ziele direkt bedienbar.
- [x] **ALO-028 – Widget-Stapel**: Mehrere Widgets teilen Platz, wechselbar.
- [ ] **ALO-029 – Animierte App-Ordner**: Öffnen aus Position im Raster.
- [x] **ALO-031 – Morgenmodus**: Wählbare Tagesstart-Ansicht.
- [x] **ALO-032 – Abendmodus**: Tagesabschluss, Schlaf und offene Aufgaben.
- [x] **ALO-033 – Trainingsmodus**: Relevante Apps und Aktionen erhalten Vorrang.
- [x] **ALO-035 – Universelle Schnellaktionen**: Häufige Aktionen per langem Drücken.
- [x] **ALO-045 – Gesprächsordner**: Chats nach Themen organisieren.
- [x] **ALO-046 – Angeheftete Unterhaltungen**: Wichtige Chats oben erreichbar.
- [ ] **ALO-050 – Sprachaktivitätsanimation**: Reagiert sichtbar auf tatsächliche Spracheingaben.
- [x] **ALO-053 – Bearbeitbare Prompts**: Eingaben korrigieren und erneut absenden.
- [x] **ALO-072 – Aktionsvorschau**: Änderungen vollständig vor Bestätigung sichtbar.
- [ ] **ALO-078 – Mira-Schnellzugriff**: Aus jeder freigegebenen App öffnen.
- [x] **ALO-079 – Schwebender Mira-Dialog**: Aktueller App-Zustand bleibt erhalten.
- [x] **ALO-081 – Animierte Nachrichtenblasen**: Neue Nachrichten ohne Scrollsprünge.
- [x] **ALO-083 – Antworten mit Zitat**: Antippen führt zur ursprünglichen Nachricht.
- [ ] **ALO-087 – Animierte Audiowellen**: Tatsächliche Aufnahme und Wiedergabe abbilden.
- [x] **ALO-092 – Chat-Hintergründe**: Eigene Einstellungen kontogebunden.
- [ ] **ALO-101 – Erweiterte Freundesprofile**: Freigegebene Interessen und Aktivitäten.
- [x] **ALO-102 – Individuelle Profilbanner**: Auswählen und wieder entfernen.
- [x] **ALO-103 – Animierte Profilrahmen**: Optional dezent auf Interaktionen reagieren.
- [x] **ALO-107 – Gegenseitige Motivation**: Kurze Reaktionen unter persönlichen Benachrichtigungsregeln.
- [x] **ALO-111 – Freundschaftsjubiläen**: Tatsächliche Meilensteine optional anzeigen.
- [ ] **ALO-121 – Animierte Gesundheitsringe**: Echte Tageswerte und persönliche Ziele.
- [ ] **ALO-122 – Interaktives Wasserglas**: Füllstand folgt protokollierter Trinkmenge.
- [x] **ALO-123 – Gesundheits-Zeitstrahl**: Messungen und Aktivitäten zeitlich nachvollziehbar.
- [x] **ALO-127 – Muskelgruppenvisualisierung**: Trainierte Gruppen anhand vorhandener Übungen hervorheben.
- [x] **ALO-129 – Trainingsplan-Editor**: Übungen ohne Datenverlust sortieren und austauschen.
- [x] **ALO-131 – Animierte Pausentimer**: Zeit und verbleibende Pause auch beim App-Wechsel korrekt.
- [x] **ALO-132 – Trainings-Liveansicht**: Satz, Wiederholungen und Pause jederzeit erreichbar.
- [x] **ALO-135 – Trainingsvergleich**: Zwei Einheiten übersichtlich gegenüberstellen.
- [x] **ALO-140 – Jahresrückblick Fitness**: Reale Daten exportierbar.
- [x] **ALO-141 – Persönlicher Levelverlauf**: Fortschritt und Voraussetzungen nächstes Level.
- [x] **ALO-142 – Animierte Levelaufstiege**: Genau einmal visualisieren.
- [x] **ALO-143 – Erweiterte Erfolgsübersicht**: Kategorien und Fortschritt filterbar.
- [x] **ALO-144 – Persönliche Trophäenvitrine**: Freigeschaltete Erfolge individuell präsentieren.
- [x] **ALO-152 – Battle-Lobby**: Gegner, Modus und Bereitschaft vor Start.
- [x] **ALO-154 – Battle-Ergebnisanimation**: Nur bestätigtes Endergebnis bestimmt Darstellung.
- [x] **ALO-157 – Ranglistenfilter**: Freunde, Zeitraum, Disziplin getrennt.
- [x] **ALO-162 – Animierte App-Vorschauen**: Tatsächliche Funktionen zeigen.
- [x] **ALO-169 – Visueller Mini-App-Editor**: Unterstützte Bausteine ohne Programmierung anordnen.
- [x] **ALO-172 – Eigene App-Icons**: Symbole und Farben persönlicher Apps wählen.
- [x] **ALO-179 – Persönliches Reisetagebuch**: Freiwillig Orte, Bilder, Erinnerungen zusammenführen.
- [x] **ALO-181 – Einheitliche Spielebibliothek**: Favoriten, zuletzt gespielt und verfügbare Spiele getrennt.
- [x] **ALO-183 – Neonhain weiterentwickeln**: Neue eigenständige Aktivitäten in vorhandener Welt.
- [ ] **ALO-184 – Neonhain-Leistungsoptimierung**: Messungen: weniger Ressourcen bei erhaltener Darstellung.
- [x] **ALO-185 – Dart-Duell erweitern**: Optionale 3D-Wurfsteuerung und bestehende Eingaben gemeinsam.
- [ ] **ALO-189 – Universeller Spielmodus**: Vollbild, Ton, Steuerung und Beenden konsistent.
- [x] **ALO-190 – Persönlicher Alo-Jahresrückblick**: Freigegebene Aktivitäten zu animiertem Rückblick.

## Integration
- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.

## Arbeitsregister für #913 am 28.12.2026

Codex hat auf Hendriks Wunsch #913 übernommen. Die erste Lieferung endete bei 4523e293. Die Fortsetzung enthält #910 über main und eigene Änderungen bis 9c3ce383. Jarvis prüft den Merge. Ein Häkchen oben gilt für das konkrete fachliche Kriterium mit lokalem Nachweis. Die komplette Geräteabnahme und die Freigabe zur Produktion sind getrennt davon.

### Bedienung, Startseite und Widgets

| ALO | Umsetzung und Nachweis | Grenzen der Prüfung |
|---|---|---|
| 001, 004, 006, 007 | 255db9c3 und 4f2b64c2 bündeln Zeiten und Federkurven für Dock, App-Kacheln, Buttons und Menüs. motion-2027 und alo-page-motion prüfen Einstellungen und Navigation. | Sichtprüfung sämtlicher Karten und 60 FPS auf Referenzgeräten stehen aus. |
| 002, 003, 005 | alo-page-transition nutzt Icon-Koordinaten und Verlauf. Chromium testet Hin- und Rückweg. | Browser ohne View Transitions wechseln direkt. |
| 008–010, 121, 122 | #908 bringt Zahlen, Balken, Diagramme, Ringe und Wasserglas. Der kombinierte Teststand enthält 9daef2eb. | #908 ist eine separate PR. |
| 011–013 | Ladezeilen in der Rangliste, Radix-Menüs erscheinen am Auslöser, Dialogzeiten über gemeinsame Variablen. | Kein visueller Vergleich aller Dialogvarianten. |
| 014 | Swipe-Module verwenden dieselbe Bewegungspräferenz. module-swipe-gesture und module-swipe-transition prüfen Ausnahmen. | Physisches Touchgerät ausstehend. |
| 015, 016 | Maximal zwei sichtbare Meldungen, Schließen und mobiler Abstand zum oberen Bildschirmrand. Erfolgssymbol animiert beim Einblenden. | Bildschirmtastatur und gleichzeitige Aktionen am Gerät prüfen. |
| 017, 029 | Dock-Ordner öffnen vom Auslöser, feedback-safety prüft Vibration mit Ein- und Ausschalten. | Keine Hardware-Vibration verifiziert. |
| 022, 024, 031–033 | AloDay zeigt eine Begrüßung und wählbare App-Gruppen. DaySummary liest Aufgaben und protokollierten Schlaf erst beim Aufklappen. alo-day und Chromium prüfen Zeitgrenzen, Trainingsmodus, Rückkehr und Löschen des Verlaufs. | Zusammenfassung nur im gewählten Morgen- oder Abendmodus. |
| 026–028 | DashboardGrid behält Größen und Inhalte und kann sichtbare Widgets stapeln. dashboard-layout prüft leere Platzhalter. LivePlan und TrainingStudio bieten direkte Plan- und Zielsteuerung. | Größen und direkte Aufgabenbedienung auf allen Breiten prüfen. |
| 035, 078, 079 | App-Bibliothek im Dock gedrückt halten oder Umschalt+F10. Mira und Schnellerfassung öffnen im Dialog. alo-personal.spec prüft URL, Schließen und Fokusrückgabe. | Mira ist in Mira und Nexus bereits vorhanden. Ansichten ohne Dock haben keinen neuen Auslöser. |

### Mira, Nexus und Freunde

| ALO | Umsetzung und Nachweis | Grenzen der Prüfung |
|---|---|---|
| 045, 046 | aac620cf ergänzt MiraFolders für beide Verlaufsansichten. alo-day prüft Sortierung, entfernte Sitzungen und ungültige Daten. | Gerätegebunden. |
| 050, 087 | 4f2b64c2 reagiert auf erkannten Sprachtext. VoiceLevel zeigt echte Samples und Pegel bei Schnellerfassung und unterstützter Wiedergabe. | Ohne captureStream bleibt der native Player mit Zeitfortschritt. Keine echte Mikrofonabnahme oder neue Nexus-Audionachrichten. |
| 053, 072 | Bestehende Fragenbearbeitung und Aktionskarten zeigen Text, Termin bzw. Dokument vor dem Speichern. mira-question-flow und mira-action-cards bestanden. | Keine neuen Mira-Aktionen oder kostenpflichtigen Modelltests. |
| 081, 083 | NexusMessageRow und NexusReplyPreview mit bestehenden Tests nexus-bubbles und nexus-reply-preview. | Verlaufssprünge bei nachgeladenen Nachrichten am Gerät prüfen. |
| 092 | Lokale Auswahl aus vier Hintergründen. alo-day prüft Kontoschlüssel und Ablehnung freier CSS-Werte. | Keine Cloud-Synchronisierung. |
| 101, 107 | Interessen in der geöffneten Direktnachricht nur aus explizitem Text des Gegenübers. 9c3ce383 prüft fremde Absender, Räume und andere Unterhaltungen. Motivation und Interessen sind Entwürfe. Der normale Chatversand behält seine Regeln. | Interessen sind auf den geladenen Verlauf begrenzt. Keine automatischen Nachrichten. |
| 102, 103 | AloIdentity bietet drei Banner, Entfernen und einen optionalen Profilrahmen mit Fokus- und Hover-Reaktion. | Auf dem eigenen Gerät sichtbar. |
| 111 | Freundesprofil zeigt den Jahrestag beim Aufklappen. Grundlage ist updated_at der angenommenen Freundschaft, das beim Bestätigen gesetzt wird. alo-personal prüft Datum, fehlende Werte und Zukunft. | Bei späterer Änderung dieses Zeitstempels ist der ursprüngliche Annahmezeitpunkt nicht rekonstruierbar. |

### Sport, Spiele und persönliche Apps

| ALO | Umsetzung und Nachweis | Grenzen der Prüfung |
|---|---|---|
| 123 | Gesundheitsverlauf als chronologische Liste mit lokalem Kalendertag, Quellen und Messwerten. | Die Quelle liefert Tageswerte ohne Uhrzeit. |
| 127, 135, 140 | TrainingReview ordnet fünf Grundübungen zu, trennt unvereinbare Einheiten und exportiert das laufende Kalenderjahr bis heute über die Auswahl 366 Tage. alo-training-review prüft Schaltjahr, Zeitgrenzen, Einheiten und Zuordnung. | Muskelgruppen sind Schätzungen. |
| 129, 131, 132 | ce60f917 ergänzt einen lokalen Planeditor mit Sortieren, Austausch, Sätzen, Wiederholungen und Pausen. SmartRestTimer rechnet bei Rückkehr mit der Endzeit. alo-personal prüft Reihenfolge, letzten Satz und Zeitsprünge. | Kein Überschreiben des Coach-Plans. Keine XP für Planvorgaben. Live-Position überlebt keinen vollständigen Prozessabbruch. |
| 141, 142 | Levelgrenzen aus aktueller XP-Formel. Lokaler Höchststand verhindert Wiederholung bei erneutem Öffnen. Tests für erste Beobachtung, Aufstieg, Rückgang und beschädigten Wert. | Keine erfundenen Zeitpunkte. Einmaligkeit pro Konto und Gerät bei verfügbarem Speicher. |
| 143, 144 | BadgeGallery kombiniert Kategorie und Freischaltstatus. Maximal drei bestätigte Erfolge pro lokaler Vitrine. | Interaktion mit gefülltem synthetischem Konto ausstehend. |
| 152, 154 | Waiting-Ansicht zeigt Gegnerart, Modus und Startbereitschaft. Animation nur für die bestehende Ergebnisansicht bei finished. | Keine Änderung der serverseitigen Auswertung. |
| 157 | SharedRanking kombiniert Freunde und freigegebene Tageswerte für 1, 7 oder 30 Tage mit Einheiten oder Wiederholungen. alo-personal prüft Dubletten, Sichtbarkeit und Zeitraum. | Global bleibt die bestehende Gesamtwertung. Kein Einfluss auf XP. |
| 162, 169, 172 | BlockEditor mit fünf zulässigen Blocktypen, Sortieren, Symbol und Farbe. Vorschau und Ausführung verwenden den vorhandenen Manifest-Renderer. Chromium prüft Timer nach Neuladen. Negativtest lehnt Host-Aktionen ab. | Bausteine und Konfiguration liegen lokal. Laufende Timer und Häkchen gelten für die Sitzung. |
| 179, 190 | TravelDiary speichert Tag, Ort, Text und optional ein verkleinertes Bild. Rückblick mit Pause, Überspringen und Schließen. Aufgaben und Schlaf nur nach Auswahl. Chromium prüft Speichern, fremden Kontoschlüssel, Löschen und parallele Tab-Änderung. | Kein automatischer Standortzugriff. Kein Geräteabgleich. |
| 181 | Sammlungen und Steuerung kombinierbar. alo-day prüft Zukunftsdaten, Sortierung und Verfügbarkeit. | Nur zugängliche Spiele. |
| 183, 184 | #909 integriert, 15 Tests zu Tempo und Darstellung. 9eeb0d75 ergänzt Paketdienst und Präzision. Zwei Sandbox-Tests prüfen Halt, Zielradius und klassische Runden. | Vergleichsmessungen auf physischem Gerät stehen aus. |
| 185, 189 | #910 aus main übernommen. darts-thrower bestanden. Das Spielemenü erklärt die echte Steuerung je Titel. Vollbild und Ausstieg bleiben erhalten. | Tonsteuerung abhängig vom Spiel. Grafikwahl beibehalten. |

### Übergabe an Jarvis

#913 lässt sich einzeln mit #908 und #911 kombinieren. Die Kombination aller drei hat einen Konflikt in src/components/gta/Gta6Collections.tsx zwischen #908 und #911. #908 markiert den alten Fortschrittsbalken mit data-fill. #911 entfernt diesen Balken. Für den lokalen kombinierten Test wurde die neue Sammlungsansicht aus #911 verwendet. 44 gezielte Tests und TypeScript auf dem kombinierten Stand bestanden. Keine fremden Branches geändert.

Keine produktive Änderung, keine Änderung der Ausnahme #902 und keine Freigabe für #897. Der aktuelle Lovable-Detailbericht liegt nicht verifiziert vor.
