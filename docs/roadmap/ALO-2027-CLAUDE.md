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
- [x] **ALO-001 – Einheitliches Motion-System**: Alle Kernbereiche verwenden gemeinsame Animationswerte.
- [x] **ALO-002 – App-Öffnungsanimation**: Apps öffnen sich sichtbar aus ihrem Icon.
- [x] **ALO-003 – App-Schließanimation**: Ansicht kehrt flüssig zum Ausgangspunkt zurück.
- [x] **ALO-004 – Dock-Animationen**: Aktive Symbole reagieren weich ohne Layoutsprünge.
- [x] **ALO-005 – Dynamische Seitenübergänge**: Vorwärts- und Rückwärtsnavigation visuell unterscheidbar.
- [x] **ALO-006 – Federnde Buttons**: Unmittelbare Berührungsreaktion.
- [x] **ALO-007 – Interaktive Karten**: Dezente Druckreaktion ohne Inhaltsverschiebung.
- [x] **ALO-008 – Animierte Zahlen**: XP, Schritte und Statistiken interpolieren.
- [x] **ALO-009 – Dynamische Fortschrittsbalken**: Vom vorherigen zum aktuellen Wert wachsen.
- [x] **ALO-010 – Animierte Diagramme**: Flüssige, korrekt beschriftete Datenreihen.
- [x] **ALO-011 – Hochwertige Ladezustände**: Platzhalter entsprechen späterem Inhalt.
- [x] **ALO-012 – Animierte Kontextmenüs**: Erscheinen am auslösenden Element.
- [x] **ALO-013 – Flüssige Dialoge**: Öffnen, Schließen und Abbrechen ohne Flackern.
- [x] **ALO-014 – Gesten für Unterseiten**: Zurückwischen konfliktfrei mit horizontalen Inhalten.
- [x] **ALO-015 – Dynamische Benachrichtigungen**: Ruhig, verdecken wichtige Aktionen nicht.
- [x] **ALO-016 – Erfolgsanimationen**: Einmaliges dezentes Feedback bei Zielerreichung.
- [x] **ALO-017 – Haptisches Feedback**: Unterstützte Geräte reagieren passend.
- [x] **ALO-022 – Dynamische Begrüßung**: Tageszeit und Nutzerpräferenz.
- [x] **ALO-024 – Zuletzt verwendete Apps**: Direkt wieder öffnen.
- [x] **ALO-026 – Größenänderbare Widgets**: Größe und Inhalt ohne Abschneiden.
- [x] **ALO-027 – Interaktive Widgets**: Aufgaben und Ziele direkt bedienbar.
- [x] **ALO-028 – Widget-Stapel**: Mehrere Widgets teilen Platz, wechselbar.
- [x] **ALO-029 – Animierte App-Ordner**: Öffnen aus Position im Raster.
- [x] **ALO-031 – Morgenmodus**: Wählbare Tagesstart-Ansicht.
- [x] **ALO-032 – Abendmodus**: Tagesabschluss, Schlaf und offene Aufgaben.
- [x] **ALO-033 – Trainingsmodus**: Relevante Apps und Aktionen erhalten Vorrang.
- [x] **ALO-035 – Universelle Schnellaktionen**: Häufige Aktionen per langem Drücken.
- [x] **ALO-045 – Gesprächsordner**: Chats nach Themen organisieren.
- [x] **ALO-046 – Angeheftete Unterhaltungen**: Wichtige Chats oben erreichbar.
- [x] **ALO-050 – Sprachaktivitätsanimation**: Reagiert sichtbar auf tatsächliche Spracheingaben.
- [x] **ALO-053 – Bearbeitbare Prompts**: Eingaben korrigieren und erneut absenden.
- [x] **ALO-072 – Aktionsvorschau**: Änderungen vollständig vor Bestätigung sichtbar.
- [x] **ALO-078 – Mira-Schnellzugriff**: Aus jeder freigegebenen App öffnen.
- [x] **ALO-079 – Schwebender Mira-Dialog**: Aktueller App-Zustand bleibt erhalten.
- [x] **ALO-081 – Animierte Nachrichtenblasen**: Neue Nachrichten ohne Scrollsprünge.
- [x] **ALO-083 – Antworten mit Zitat**: Antippen führt zur ursprünglichen Nachricht.
- [x] **ALO-087 – Animierte Audiowellen**: Tatsächliche Aufnahme und Wiedergabe abbilden.
- [x] **ALO-092 – Chat-Hintergründe**: Eigene Einstellungen kontogebunden.
- [ ] **ALO-101 – Erweiterte Freundesprofile**: Freigegebene Interessen und Aktivitäten.
- [x] **ALO-102 – Individuelle Profilbanner**: Auswählen und wieder entfernen.
- [x] **ALO-103 – Animierte Profilrahmen**: Optional dezent auf Interaktionen reagieren.
- [x] **ALO-107 – Gegenseitige Motivation**: Kurze Reaktionen unter persönlichen Benachrichtigungsregeln.
- [x] **ALO-111 – Freundschaftsjubiläen**: Tatsächliche Meilensteine optional anzeigen.
- [x] **ALO-121 – Animierte Gesundheitsringe**: Echte Tageswerte und persönliche Ziele.
- [x] **ALO-122 – Interaktives Wasserglas**: Füllstand folgt protokollierter Trinkmenge.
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
- [ ] **ALO-157 – Ranglistenfilter**: Freunde, Zeitraum, Disziplin getrennt.
- [x] **ALO-162 – Animierte App-Vorschauen**: Tatsächliche Funktionen zeigen.
- [x] **ALO-169 – Visueller Mini-App-Editor**: Unterstützte Bausteine ohne Programmierung anordnen.
- [x] **ALO-172 – Eigene App-Icons**: Symbole und Farben persönlicher Apps wählen.
- [x] **ALO-179 – Persönliches Reisetagebuch**: Freiwillig Orte, Bilder, Erinnerungen zusammenführen.
- [x] **ALO-181 – Einheitliche Spielebibliothek**: Favoriten, zuletzt gespielt und verfügbare Spiele getrennt.
- [x] **ALO-183 – Neonhain weiterentwickeln**: Neue eigenständige Aktivitäten in vorhandener Welt.
- [x] **ALO-184 – Neonhain-Leistungsoptimierung**: Messungen: weniger Ressourcen bei erhaltener Darstellung.
- [x] **ALO-185 – Dart-Duell erweitern**: Optionale 3D-Wurfsteuerung und bestehende Eingaben gemeinsam.
- [x] **ALO-189 – Universeller Spielmodus**: Vollbild, Ton, Steuerung und Beenden konsistent.
- [x] **ALO-190 – Persönlicher Alo-Jahresrückblick**: Freigegebene Aktivitäten zu animiertem Rückblick.

## Integration
- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.

## Arbeitsregister für #913 am 28.12.2026

Codex hat auf Hendriks Wunsch #913 übernommen. Die erste Lieferung endete bei 4523e293. Die Fortsetzung enthält #910 über main und eigene Änderungen bis 9c3ce383. Jarvis prüft den Merge. Ein Häkchen oben gilt für das konkrete fachliche Kriterium mit lokalem Nachweis. Die komplette Geräteabnahme und die Freigabe zur Produktion sind getrennt davon.

Die letzten 24 offenen Punkte hat Claude Code am 28.12.2026 auf Hendriks Wunsch übernommen und auf dem gemeinsamen Stand mit main (#908, #909, #910, #912) und #915 geprüft.

### Bedienung, Startseite und Widgets

| ALO | Umsetzung und Nachweis | Grenzen der Prüfung |
|---|---|---|
| 001, 004, 006, 007 | 255db9c3 und 4f2b64c2 legten Zeiten und Federkurven an. Jetzt nutzen alle Bereiche `src/alo-motion-tokens.css`: Rund 160 feste Übergangszeiten sind ersetzt, motion-2027 lehnt neue feste Zeiten ab. Ein Druck verkleinert Knöpfe um 3 % und Flächen um 1,5 %; neun ältere, sich addierende Regeln sind darin aufgegangen. alo-2027.spec prüft in Chromium Reaktion, unveränderte Lage aller Nachbarn, das Dock und Stillstand bei reduzierter Bewegung. | Eigener Rhythmus bleibt bei Dart-Wurf und Zeichnungen in den Werkzeugen. 60 FPS auf Referenzgeräten nicht gemessen. |
| 002, 003, 005 | alo-page-transition nutzt Icon-Koordinaten und Verlauf. Chromium testet Hin- und Rückweg. | Browser ohne View Transitions wechseln direkt. |
| 008–010, 121, 122 | #908 ist am 28.12.2026 in main und hier übernommen: Zahlen zählen vom alten zum neuen Wert, Balken und Diagramme wachsen, Tagesringe zeigen nur erfasste Werte, das Wasserglas folgt der Trinkmenge. health-motion.test und health-motion.spec bestanden auf diesem Stand. | Echtes Handy nicht angesehen. |
| 011–013 | 011: Platzhalter in der Form des Inhalts (Zeilen, Karten, Werte) in 25 Ansichten, `LoadShapes` in LoadProblem.tsx. 012: Kontextmenüs wuchsen aus der Mitte, weil eine Regel nur Auswahlmenüs kannte; jetzt vom Auslöser. 013: Dialoge und Dock-Ordner blenden beim Schließen aus, ohne wieder aufzublitzen. alo-2027.spec misst die Deckkraft in jedem Bild für Escape, Schließen-Knopf und Tippen daneben sowie den Ursprung der Menüs. | Geprüft in Chromium, nicht in Safari. Ohne `allow-discrete` schließt der Ordner sofort. |
| 014 | Swipe-Module verwenden dieselbe Bewegungspräferenz. module-swipe-gesture und module-swipe-transition prüfen Ausnahmen. | Physisches Touchgerät ausstehend. |
| 015, 016 | 015: Meldungen verdeckten auf der Übersicht vier Kopf-Knöpfe; sie stehen jetzt darunter. Geprüft bei 320 und 390 px gegen Kopf-Knöpfe und Dock. 016: Liegestütz- und Trinkziel melden sich genau einmal am Tag je Konto (`goalMoment`, `useGoalMoment`), nicht beim späteren Öffnen und nicht nach Rückgängig und erneutem Eintragen. | Einmaligkeit gilt pro Gerät. Ohne Speicher bleibt die Meldung aus. Bildschirmtastatur am Gerät prüfen. |
| 017, 029 | 017: alo-2027.spec bildet `navigator.vibrate` nach und zählt eine Reaktion bei Ordner, Menü und Zielerreichung, keine bei ausgeschalteter Haptik. 029: Der Ordner öffnet auf 2 px genau aus seinem Symbol. Vorher war der Ursprung durch die laufende Animation verschoben. | Vibration auf echter Hardware nicht verifiziert. iPhones unterstützen sie im Browser nicht. |
| 022, 024, 031–033 | AloDay zeigt eine Begrüßung und wählbare App-Gruppen. DaySummary liest Aufgaben und protokollierten Schlaf erst beim Aufklappen. alo-day und Chromium prüfen Zeitgrenzen, Trainingsmodus, Rückkehr und Löschen des Verlaufs. | Zusammenfassung nur im gewählten Morgen- oder Abendmodus. |
| 026–028 | DashboardGrid behält Größen und Inhalte und kann sichtbare Widgets stapeln. alo-2027.spec prüft alle zehn Karten in drei Größen bei 320, 390 und 1280 px auf Abschneiden und hakt eine Aufgabe direkt in der Karte ab. dashboard-layout prüft leere Platzhalter. LivePlan und TrainingStudio bieten direkte Plan- und Zielsteuerung. | Sehr lange eigene Texte nicht in jeder Größe geprüft. |
| 035, 078, 079 | App-Bibliothek im Dock gedrückt halten oder Umschalt+F10. Mira und Schnellerfassung öffnen im Dialog. 078: Sport, Fußball, Spieldetails, Marketplace und Admin haben kein Dock und bekommen Mira in ihrer eigenen Leiste; der Browser hatte sie schon, Spiele im Spielmenü. alo-personal.spec und alo-2027.spec prüfen URL, Schließen und Fokusrückgabe. | Laufendes Training und laufendes Duell bleiben absichtlich frei. Wer die Leiste ausblendet, blendet dort auch Mira aus. |

### Mira, Nexus und Freunde

| ALO | Umsetzung und Nachweis | Grenzen der Prüfung |
|---|---|---|
| 045, 046 | aac620cf ergänzt MiraFolders für beide Verlaufsansichten. alo-day prüft Sortierung, entfernte Sitzungen und ungültige Daten. | Gerätegebunden. |
| 050, 087 | 4f2b64c2 reagiert auf erkannten Sprachtext, VoiceLevel zeigt echte Samples. alo-voice.spec nimmt mit Chromiums Testmikrofon auf und misst Ausschlag und Ruhe bei Aufnahme und Wiedergabe. Im Sprachgespräch erscheint der Puls nur mit neuem erkanntem Text. | Kein echtes Mikrofon. Ohne captureStream bleibt der native Player mit Zeitfortschritt. Keine neuen Nexus-Audionachrichten. |
| 053, 072 | Bestehende Fragenbearbeitung und Aktionskarten zeigen Text, Termin bzw. Dokument vor dem Speichern. mira-question-flow und mira-action-cards bestanden. | Keine neuen Mira-Aktionen oder kostenpflichtigen Modelltests. |
| 081, 083 | NexusMessageRow und NexusReplyPreview mit bestehenden Tests nexus-bubbles und nexus-reply-preview. | Verlaufssprünge bei nachgeladenen Nachrichten am Gerät prüfen. |
| 092 | Lokale Auswahl aus vier Hintergründen. alo-day prüft Kontoschlüssel und Ablehnung freier CSS-Werte. | Keine Cloud-Synchronisierung. |
| 101, 107 | 101: Das Freundesprofil zeigt nach Jarvis-Datenschutzprüfung nur ausdrücklich im bestätigten Direktchat gesendete Interessen. Die neue Aktivitätsaggregation bleibt gesperrt. 107: Motivation und Interessen bleiben Entwürfe, 9c3ce383 prüft fremde Absender, Räume und andere Unterhaltungen. | Die historische share_activity-Voreinstellung true beweist keine ausdrückliche Freigabe. Kontogebundene Aktivitätsfreigabe und Integration offen. Keine automatischen Nachrichten. |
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
| 157 | SharedRanking zeigt ausschließlich eigene Tageswerte für 1, 7 oder 30 Tage mit Einheiten oder Wiederholungen. Kein Abruf fremder Tageswerte bis zur ausdrücklichen Aktivitätsfreigabe. | Global bleibt die bestehende Gesamtwertung. Kein Einfluss auf XP. Freundesvergleich für neue Zeitraumfilter offen. |
| 162, 169, 172 | BlockEditor mit fünf zulässigen Blocktypen, Sortieren, Symbol und Farbe. Vorschau und Ausführung verwenden den vorhandenen Manifest-Renderer. Chromium prüft Timer nach Neuladen. Negativtest lehnt Host-Aktionen ab. | Bausteine und Konfiguration liegen lokal. Laufende Timer und Häkchen gelten für die Sitzung. |
| 179, 190 | TravelDiary speichert Tag, Ort, Text und optional ein verkleinertes Bild. Rückblick mit Pause, Überspringen und Schließen. Aufgaben und Schlaf nur nach Auswahl. Chromium prüft Speichern, fremden Kontoschlüssel, Löschen und parallele Tab-Änderung. | Kein automatischer Standortzugriff. Kein Geräteabgleich. |
| 181 | Sammlungen und Steuerung kombinierbar. alo-day prüft Zukunftsdaten, Sortierung und Verfügbarkeit. | Nur zugängliche Spiele. |
| 183, 184 | #909 integriert, 15 Tests zu Tempo und Darstellung. 9eeb0d75 ergänzt Paketdienst und Präzision. Messung vor #906 gegen jetzt, gleiche Fahrt mit gleicher Uhr und gleichem Zufall in Chromium: 3,79 auf 2,81 Mio. gezeichnete Eckpunkte je Bild (minus 26 %), 2.858 auf 2.187 KB neuer Speicher je Bild (minus 23 %), das verglichene Bild ohne sichtbare Abweichung. | Software-Darstellung im Rechenzentrum. Bildrate und Akku auf einem echten Handy sind nicht gemessen. |
| 185, 189 | #910 aus main übernommen, darts-thrower bestanden. 189: Jedes Spiel hat dasselbe Menü in derselben Reihenfolge: Steuerung, Ton, Mira, Vollbild, Beenden. Spiele ohne Ton sagen das. alo-2027.spec prüft Kupferkern und Neonhain. | Nur Neonhain hat Ton. Grafikwahl unverändert. |

### Übergabe an Jarvis

#908 bis #912 und #915 sind über main enthalten. Für den GTA VI Hub gilt der Stand aus #911; geändert sind dort nur feste Übergangszeiten. Keine fremden Branches geändert.

Keine produktive Änderung, keine Änderung der Ausnahme #902 und keine Freigabe für #897. Der aktuelle Lovable-Detailbericht liegt nicht verifiziert vor.

### Jarvis-Datenschutzprüfung (29.12.)

ALO-101 und ALO-157 bleiben Teilimplementierungen. Historisch voreingestellte Profilfreigaben sind kein Nachweis für ausdrückliches Teilen neuer Aktivitätsauswertungen. Keine fremden Tageswerte im neuen Freundesprofil/Zeitraumvergleich; der bestehende Gesamtrang und persönliche Werte bleiben unverändert. Browsernegative prüfen, dass kein Fremdabruf stattfindet. Für die spätere Aktivierung ist ein geprüfter kontogebundener Freigabeweg erforderlich. Keine Datenbankmigration.
