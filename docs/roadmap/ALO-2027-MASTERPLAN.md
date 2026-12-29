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

## 001–020 · Bewegung, Animationen und Bediengefühl

- [ ] **ALO-001 · C · Einheitliches Motion-System** – Alle Kernbereiche verwenden gemeinsame Animationswerte.
- [ ] **ALO-002 · C · App-Öffnungsanimation** – Apps öffnen sich sichtbar aus ihrem Icon.
- [ ] **ALO-003 · C · App-Schließanimation** – Ansicht kehrt flüssig zum Ausgangspunkt zurück.
- [ ] **ALO-004 · C · Dock-Animationen** – Aktive Symbole reagieren weich ohne Layoutsprünge.
- [ ] **ALO-005 · C · Dynamische Seitenübergänge** – Vorwärts- und Rückwärtsnavigation visuell unterscheidbar.
- [ ] **ALO-006 · C · Federnde Buttons** – Unmittelbare Berührungsreaktion.
- [ ] **ALO-007 · C · Interaktive Karten** – Dezente Druckreaktion ohne Inhaltsverschiebung.
- [ ] **ALO-008 · C · Animierte Zahlen** – XP, Schritte und Statistiken interpolieren.
- [ ] **ALO-009 · C · Dynamische Fortschrittsbalken** – Vom vorherigen zum aktuellen Wert wachsen.
- [ ] **ALO-010 · C · Animierte Diagramme** – Flüssige, korrekt beschriftete Datenreihen.
- [ ] **ALO-011 · C · Hochwertige Ladezustände** – Platzhalter entsprechen späterem Inhalt.
- [ ] **ALO-012 · C · Animierte Kontextmenüs** – Erscheinen am auslösenden Element.
- [ ] **ALO-013 · C · Flüssige Dialoge** – Öffnen, Schließen und Abbrechen ohne Flackern.
- [ ] **ALO-014 · C · Gesten für Unterseiten** – Zurückwischen konfliktfrei mit horizontalen Inhalten.
- [ ] **ALO-015 · C · Dynamische Benachrichtigungen** – Ruhig, verdecken wichtige Aktionen nicht.
- [ ] **ALO-016 · C · Erfolgsanimationen** – Einmaliges dezentes Feedback bei Zielerreichung.
- [ ] **ALO-017 · C · Haptisches Feedback** – Unterstützte Geräte reagieren passend.
- [ ] **ALO-018 · J · Bewegungsintensität** – Aus, Dezent und Dynamisch in Einstellungen.
- [ ] **ALO-019 · X · Automatische Leistungsanpassung** – Schwächere Geräte reduzieren aufwendige Effekte kontrolliert.
- [ ] **ALO-020 · X · Motion-Qualitätsprüfung** – Kernabläufe auch mit reduzierter Bewegung vollständig.

## 021–040 · Persönliche Startseite und App-System

- [ ] **ALO-021 · J · Persönliche Tagesübersicht** – Termine, Aufgaben und Trainingsziele gemeinsam.
- [ ] **ALO-022 · C · Dynamische Begrüßung** – Tageszeit und Nutzerpräferenz.
- [ ] **ALO-023 · J · Intelligente App-Vorschläge** – Eigene lokale Nutzung.
- [ ] **ALO-024 · C · Zuletzt verwendete Apps** – Direkt wieder öffnen.
- [ ] **ALO-025 · J · Frei konfigurierbare Widget-Seiten** – Mehrere persönliche Seiten speichern.
- [ ] **ALO-026 · C · Größenänderbare Widgets** – Größe und Inhalt ohne Abschneiden.
- [ ] **ALO-027 · C · Interaktive Widgets** – Aufgaben und Ziele direkt bedienbar.
- [ ] **ALO-028 · C · Widget-Stapel** – Mehrere Widgets teilen Platz, wechselbar.
- [ ] **ALO-029 · C · Animierte App-Ordner** – Öffnen aus Position im Raster.
- [ ] **ALO-030 · J · Flexible Dock-Profile** – Eigene Dock-Zusammenstellungen wechseln.
- [ ] **ALO-031 · C · Morgenmodus** – Wählbare Tagesstart-Ansicht.
- [ ] **ALO-032 · C · Abendmodus** – Tagesabschluss, Schlaf und offene Aufgaben.
- [ ] **ALO-033 · C · Trainingsmodus** – Relevante Apps und Aktionen erhalten Vorrang.
- [ ] **ALO-034 · J · Fokusmodus erweitern** – Timer, erlaubte Apps, Ablenkungsfilter konfigurierbar.
- [ ] **ALO-035 · C · Universelle Schnellaktionen** – Häufige Aktionen per langem Drücken.
- [ ] **ALO-036 · X · Globale Suche ausbauen** – Apps, Aufgaben, Einstellungen, freigegebene Inhalte auffindbar.
- [ ] **ALO-037 · J · Persönliche Suchfavoriten** – Häufige Suchtreffer anheften.
- [ ] **ALO-038 · X · Startseiten-Backup** – Layouts exportieren und wiederherstellen.
- [ ] **ALO-039 · J · Gerätespezifische Layouts** – Smartphone und Tablet passende Anordnungen.
- [ ] **ALO-040 · X · Kontosichere Personalisierung** – Bei Kontowechsel nur eigene Einstellungen.

## 041–060 · Mira 2.0

- [ ] **ALO-041 · J · Persönliches Mira-Profil** – Ansprache, Sprache, Antwortstil bestimmbar.
- [ ] **ALO-042 · X · Kontrollierbares Langzeitgedächtnis** – Erinnerungen einzeln einsehbar und löschbar.
- [ ] **ALO-043 · J · Erinnerungsvorschläge** – Vor dauerhaftem Speichern persönlicher Infos fragen.
- [ ] **ALO-044 · X · Temporäre Gespräche** – Keine dauerhaften Erinnerungen.
- [ ] **ALO-045 · C · Gesprächsordner** – Chats nach Themen organisieren.
- [ ] **ALO-046 · C · Angeheftete Unterhaltungen** – Wichtige Chats oben erreichbar.
- [ ] **ALO-047 · X · Gesprächssuche** – Treffer führen zur Nachricht.
- [ ] **ALO-048 · J · Gesprächszusammenfassungen** – Lange Chats auf Wunsch zusammenfassen.
- [ ] **ALO-049 · J · Sprachunterhaltung** – Vollständiger Sprachdialog auf unterstützten Geräten.
- [ ] **ALO-050 · C · Sprachaktivitätsanimation** – Reagiert sichtbar auf tatsächliche Spracheingaben.
- [ ] **ALO-051 · X · Unterbrechbare Antworten** – Laufende Antworten sofort stoppen.
- [ ] **ALO-052 · J · Antwortvarianten** – Alternativen erzeugen und vergleichen.
- [ ] **ALO-053 · C · Bearbeitbare Prompts** – Eingaben korrigieren und erneut absenden.
- [ ] **ALO-054 · J · Intelligente Folgefragen** – Höchstens drei passende optionale Folgeaktionen.
- [ ] **ALO-055 · X · Quellenübersicht** – Quellen nachvollziehbar und auswählbar.
- [ ] **ALO-056 · J · Dokumentenarbeitsbereich** – Freigegebene Dokumente bearbeiten und zusammenfassen.
- [ ] **ALO-057 · J · Bildverständnis** – Unterstützte Anbieter analysieren ausdrücklich gewählte Bilder.
- [ ] **ALO-058 · X · Modellübersicht** – Verfügbarkeit, Fähigkeiten, mögliche Kosten vorher sichtbar.
- [ ] **ALO-059 · J · Offline-Grundfunktionen** – Lokale Suche, Notizen, einfache Befehle ohne Anbieter.
- [ ] **ALO-060 · X · Persönlicher Datenschutzbereich** – Zeigt tatsächlich erlaubte Informationen.

## 061–080 · Mira steuert Alo

- [ ] **ALO-061 · J · Natürlichsprachliche Navigation** – Öffne mein Training führt direkt dorthin.
- [ ] **ALO-062 · J · Aufgaben per Gespräch** – Nach Bestätigung echte Aufgabe.
- [ ] **ALO-063 · J · Termine per Gespräch** – Datum, Uhrzeit und Titel vor Speicherung sichtbar.
- [ ] **ALO-064 · J · Erinnerungen per Sprache** – Erstellen und ändern.
- [ ] **ALO-065 · J · Persönliche Tagesplanung** – Bearbeitbarer Plan aus freigegebenen Infos.
- [ ] **ALO-066 · J · Wochenplanung** – Aufgaben, Training und freie Zeit gemeinsam.
- [ ] **ALO-067 · J · Trainingsplanung** – Speicherbare Vorschläge mit Übungen und Pausen.
- [ ] **ALO-068 · J · Nachrichtenvorschläge** – Entwürfe in Nexus übernehmen.
- [ ] **ALO-069 · X · Persönliche Automationen** – Wiederkehrende klar begrenzte Aktionen definieren.
- [ ] **ALO-070 · X · Automationsübersicht** – Deaktivierbar und nachvollziehbar.
- [ ] **ALO-071 · X · Mehrstufige Aktionen** – Betroffene Apps und Schritte vor Ausführung zeigen.
- [ ] **ALO-072 · C · Aktionsvorschau** – Änderungen vollständig vor Bestätigung sichtbar.
- [ ] **ALO-073 · X · Rückgängig-Funktion** – Unterstützte Aktionen sofort zurücknehmen.
- [ ] **ALO-074 · X · Berechtigung je App** – Nur ausdrücklich freigegebene Funktionen und Daten.
- [ ] **ALO-075 · J · Persönlicher Morgenbericht** – Optional wichtige Infos bündeln.
- [ ] **ALO-076 · J · Persönlicher Abendbericht** – Erledigtes und offene Aufgaben zusammenfassen.
- [ ] **ALO-077 · X · Kontextübergabe zwischen Apps** – Inhalte einzeln vor Übergabe auswählen.
- [ ] **ALO-078 · C · Mira-Schnellzugriff** – Aus jeder freigegebenen App öffnen.
- [ ] **ALO-079 · C · Schwebender Mira-Dialog** – Aktueller App-Zustand bleibt erhalten.
- [ ] **ALO-080 · X · Mira-Aktionsverlauf** – Zeitpunkt und Ergebnis dokumentiert.

## 081–100 · Nexus Chat 2.0

- [ ] **ALO-081 · C · Animierte Nachrichtenblasen** – Neue Nachrichten ohne Scrollsprünge.
- [ ] **ALO-082 · J · Emoji-Reaktionen** – Hinzufügen, wechseln, entfernen.
- [ ] **ALO-083 · C · Antworten mit Zitat** – Antippen führt zur ursprünglichen Nachricht.
- [ ] **ALO-084 · X · Nachrichten bearbeiten** – Synchronisiert und gekennzeichnet.
- [ ] **ALO-085 · X · Nachrichten zurückziehen** – Lösch- und Aufbewahrungsregeln einhalten.
- [ ] **ALO-086 · J · Sprachnachrichten** – Aufnahme, Vorschau, Abbruch, Versand.
- [ ] **ALO-087 · C · Animierte Audiowellen** – Tatsächliche Aufnahme und Wiedergabe abbilden.
- [ ] **ALO-088 · X · Bildergalerie je Chat** – Autorisierte Teilnehmer sehen gemeinsame Medien.
- [ ] **ALO-089 · X · Dateiversand** – Server prüft erlaubte Typen und Größen.
- [ ] **ALO-090 · J · Nachrichtenfavoriten** – Persönlich gespeichert.
- [ ] **ALO-091 · J · Angeheftete Nachrichten** – Berechtigte Mitglieder können anheften.
- [ ] **ALO-092 · C · Chat-Hintergründe** – Eigene Einstellungen kontogebunden.
- [ ] **ALO-093 · X · Tippindikator** – Verschwindet zuverlässig nach Inaktivität.
- [ ] **ALO-094 · X · Lesebestätigungen** – Sichtbarkeit selbst einstellen.
- [ ] **ALO-095 · X · Online-Status** – Freiwillig und widerrufbar.
- [ ] **ALO-096 · X · Gruppenrollen** – Besitzer, Moderatoren, Mitglieder klar getrennte Rechte.
- [ ] **ALO-097 · J · Gruppenumfragen** – Abstimmen und Ergebnisse nachvollziehen.
- [ ] **ALO-098 · J · Gemeinsame Chat-Aufgaben** – Nachrichten in zugewiesene Aufgaben umwandeln.
- [ ] **ALO-099 · X · Warteschlange für Offline-Nachrichten** – Erneuter Versand ohne Duplikate.
- [ ] **ALO-100 · X · Geräteübergreifende Synchronisierung** – Zwei Testgeräte konsistente Nachrichten und Zustände.

## 101–120 · Freunde, Community und gemeinsame Erlebnisse

- [ ] **ALO-101 · C · Erweiterte Freundesprofile** – Freigegebene Interessen und Aktivitäten.
- [ ] **ALO-102 · C · Individuelle Profilbanner** – Auswählen und wieder entfernen.
- [ ] **ALO-103 · C · Animierte Profilrahmen** – Optional dezent auf Interaktionen reagieren.
- [ ] **ALO-104 · J · Persönliche Statusmeldungen** – Mit Ablaufzeit veröffentlichen.
- [ ] **ALO-105 · J · Freundesgruppen** – Kontakte privaten Gruppen zuordnen.
- [ ] **ALO-106 · J · Gemeinsame Tagesziele** – Freunde nehmen gemeinsames Ziel ausdrücklich an.
- [ ] **ALO-107 · C · Gegenseitige Motivation** – Kurze Reaktionen unter persönlichen Benachrichtigungsregeln.
- [ ] **ALO-108 · J · Gemeinsame Trainingsplanung** – Zwei Nutzer stimmen Termine ab.
- [ ] **ALO-109 · X · Aktivitätsfeed** – Nur freigegebene Aktivitäten chronologisch.
- [ ] **ALO-110 · X · Privatsphäre je Aktivität** – Sichtbarkeit vor/nach Teilen ändern.
- [ ] **ALO-111 · C · Freundschaftsjubiläen** – Tatsächliche Meilensteine optional anzeigen.
- [ ] **ALO-112 · J · Gemeinsame Sammlungen** – Freigegebene Links, Apps, Notizen bündeln.
- [ ] **ALO-113 · X · Private Clubs** – Kontrollierte Einladungen.
- [ ] **ALO-114 · J · Club-Challenges** – Gemeinsame Ziele verfolgen.
- [ ] **ALO-115 · J · Club-Kalender** – Berechtigte Mitglieder verwalten Ereignisse.
- [ ] **ALO-116 · J · Gemeinsame Spieleabende** – Einladungen führen zur richtigen Spielrunde.
- [ ] **ALO-117 · J · Freunde direkt herausfordern** – Annehmen, ablehnen, zurückziehen.
- [ ] **ALO-118 · X · Blockierfunktion** – Gesperrte Kontakte keine neuen Direktkontakte.
- [ ] **ALO-119 · X · Meldefunktion** – Problematische Inhalte gezielt melden.
- [ ] **ALO-120 · X · Sicherheitszentrum für soziale Kontakte** – Freigaben, Blockierungen und aktive Einladungen zentral.

## 121–140 · Alo Health und Training

- [ ] **ALO-121 · C · Animierte Gesundheitsringe** – Echte Tageswerte und persönliche Ziele.
- [ ] **ALO-122 · C · Interaktives Wasserglas** – Füllstand folgt protokollierter Trinkmenge.
- [ ] **ALO-123 · C · Gesundheits-Zeitstrahl** – Messungen und Aktivitäten zeitlich nachvollziehbar.
- [ ] **ALO-124 · J · Schlafübersicht** – Fehlende Messwerte als fehlend kennzeichnen.
- [ ] **ALO-125 · J · Erholungsübersicht** – Messwerte und Berechnungsgrundlagen sichtbar.
- [ ] **ALO-126 · J · Persönliche Belastungstrends** – Trainingswochen vergleichen.
- [ ] **ALO-127 · C · Muskelgruppenvisualisierung** – Trainierte Gruppen anhand vorhandener Übungen hervorheben.
- [ ] **ALO-128 · J · Eigene Übungen** – Name, Einheit und Zielmuskelgruppe definieren.
- [ ] **ALO-129 · C · Trainingsplan-Editor** – Übungen ohne Datenverlust sortieren und austauschen.
- [ ] **ALO-130 · J · Adaptive Trainingsvorschläge** – Dokumentierte Leistung und Nutzerziele berücksichtigen.
- [ ] **ALO-131 · C · Animierte Pausentimer** – Zeit und verbleibende Pause auch beim App-Wechsel korrekt.
- [ ] **ALO-132 · C · Trainings-Liveansicht** – Satz, Wiederholungen und Pause jederzeit erreichbar.
- [ ] **ALO-133 · J · Supersätze** – Mehrere Übungen zu Serie verbinden.
- [ ] **ALO-134 · X · Persönliche Rekordhistorie** – Frühere Bestwerte chronologisch erhalten.
- [ ] **ALO-135 · C · Trainingsvergleich** – Zwei Einheiten übersichtlich gegenüberstellen.
- [ ] **ALO-136 · X · Laufstreckenübersicht** – Freigegebene GPS-Daten datenschutzgerecht darstellen.
- [ ] **ALO-137 · X · Health-Connect-Synchronisierung** – Kontogebunden, keine Doppelzählung.
- [ ] **ALO-138 · X · Smartwatch-Anbindung** – Messungen eindeutig Ursprung zuordnen.
- [ ] **ALO-139 · X · Gemeinsames Gym-Training** – Partner nur vereinbarte Zusammenfassungen.
- [ ] **ALO-140 · C · Jahresrückblick Fitness** – Reale Daten exportierbar.

## 141–160 · Gamification, Battles und Belohnungen

- [ ] **ALO-141 · C · Persönlicher Levelverlauf** – Fortschritt und Voraussetzungen nächstes Level.
- [ ] **ALO-142 · C · Animierte Levelaufstiege** – Genau einmal visualisieren.
- [ ] **ALO-143 · C · Erweiterte Erfolgsübersicht** – Kategorien und Fortschritt filterbar.
- [ ] **ALO-144 · C · Persönliche Trophäenvitrine** – Freigeschaltete Erfolge individuell präsentieren.
- [ ] **ALO-145 · J · Wöchentliche Herausforderungen** – Klarer Zeitraum, nachvollziehbarer Fortschritt.
- [ ] **ALO-146 · J · Mehrstufige Challenges** – Teilziele einzeln speichern und werten.
- [ ] **ALO-147 · X · Kooperative Challenges** – Fortschritt je Teilnehmer nachvollziehbar.
- [ ] **ALO-148 · J · Saisonpass ohne Kaufzwang** – Nur bestätigte Saisonereignisse.
- [ ] **ALO-149 · X · Saisonhistorie** – Tatsächliche Ergebnisse abgeschlossener Saisons abrufbar.
- [ ] **ALO-150 · X · Verifizierte Saisonquelle** – Autorisierte Wertung höchstens einmal Punkte je Ereignis.
- [ ] **ALO-151 · X · Micro-Challenge-Boni** – Server prüft Zielerreichung und einmalige Vergabe.
- [ ] **ALO-152 · C · Battle-Lobby** – Gegner, Modus und Bereitschaft vor Start.
- [ ] **ALO-153 · X · Synchronisierter Countdown** – Beide Geräte gleicher serverseitiger Startzeitpunkt.
- [ ] **ALO-154 · C · Battle-Ergebnisanimation** – Nur bestätigtes Endergebnis bestimmt Darstellung.
- [ ] **ALO-155 · J · Revanche-Funktion** – Eigenständige neue Runde.
- [ ] **ALO-156 · J · Turniermodus** – Privater Turnierbaum.
- [ ] **ALO-157 · C · Ranglistenfilter** – Freunde, Zeitraum, Disziplin getrennt.
- [ ] **ALO-158 · X · XP-Verlauf** – Grund, Zeitpunkt und Betrag dokumentiert.
- [ ] **ALO-159 · X · Dart-Regel erhalten** – Admin-Bonus 20 XP je 24 Stunden entsprechend PR #902.
- [ ] **ALO-160 · X · Schutz bestehender Leistungen** – Historische XP, Rekorde und Trainingswerte unverändert.

## 161–180 · Marketplace, Mini-Apps und persönliche Werkzeuge

- [ ] **ALO-161 · J · Personalisierter Marketplace** – Lokal gewählte Interessen berücksichtigen.
- [ ] **ALO-162 · C · Animierte App-Vorschauen** – Tatsächliche Funktionen zeigen.
- [ ] **ALO-163 · X · Interaktive Testversionen** – Mini-Apps isoliert vor Installation ausprobieren.
- [ ] **ALO-164 · J · Persönliche Wunschliste** – Kontogebundene Vormerkungen.
- [ ] **ALO-165 · X · App-Bewertungen** – Je Konto und App eine änderbare Bewertung.
- [ ] **ALO-166 · J · Versionshistorie** – Änderungen vor Update erkennbar.
- [ ] **ALO-167 · X · Berechtigungsübersicht** – Benötigte Daten und Rechte verständlich.
- [ ] **ALO-168 · X · Sichere App-Aktualisierung** – Neue Berechtigungen erneut zustimmen.
- [ ] **ALO-169 · C · Visueller Mini-App-Editor** – Unterstützte Bausteine ohne Programmierung anordnen.
- [ ] **ALO-170 · J · Mira-App-Generator erweitern** – Beschreibung ergibt validierte bedienbare App-Vorschau.
- [ ] **ALO-171 · J · Persönliche App-Vorlagen** – Checklisten, Tracker und Rechner als Vorlage speichern.
- [ ] **ALO-172 · C · Eigene App-Icons** – Symbole und Farben persönlicher Apps wählen.
- [ ] **ALO-173 · J · Persönliche Finanzübersicht** – Einnahmen/Ausgaben lokal kategorisieren und exportieren.
- [ ] **ALO-174 · X · Einkaufslisten mit Freunden** – Freigegebene Listen konfliktarm synchronisieren.
- [ ] **ALO-175 · J · Persönlicher Kalender** – Termine, Aufgaben und Training gemeinsam.
- [ ] **ALO-176 · J · Gewohnheitstracker** – Flexible Wochentage.
- [ ] **ALO-177 · J · Wissenssammlung** – Notizen, Links, eigene Dokumente thematisch verbinden.
- [ ] **ALO-178 · J · Lernkarten-App** – Lernfortschritt und Wiederholungsintervalle speichern.
- [ ] **ALO-179 · C · Persönliches Reisetagebuch** – Freiwillig Orte, Bilder, Erinnerungen zusammenführen.
- [ ] **ALO-180 · X · Mini-App-Datenexport** – Persönliche Inhalte beim Entfernen exportierbar.

## 181–200 · Spiele, technische Exzellenz und Zukunft

- [ ] **ALO-181 · C · Einheitliche Spielebibliothek** – Favoriten, zuletzt gespielt und verfügbare Spiele getrennt.
- [ ] **ALO-182 · X · Spielstände über Geräte hinweg** – Freigegebene Spielstände konfliktgesichert synchronisieren.
- [ ] **ALO-183 · C · Neonhain weiterentwickeln** – Neue eigenständige Aktivitäten in vorhandener Welt.
- [ ] **ALO-184 · C · Neonhain-Leistungsoptimierung** – Messungen: weniger Ressourcen bei erhaltener Darstellung.
- [ ] **ALO-185 · C · Dart-Duell erweitern** – Optionale 3D-Wurfsteuerung und bestehende Eingaben gemeinsam.
- [ ] **ALO-186 · J · Schachtraining** – Lokale Analyse, Stellungseditor, Trainingsaufgaben nachvollziehbar.
- [ ] **ALO-187 · J · Gemeinsame Minispiele** – Private synchronisierte Runden.
- [ ] **ALO-188 · X · Eigene Spiel-Challenges** – Persönliche Herausforderungen ohne freie XP-Vergabe.
- [ ] **ALO-189 · C · Universeller Spielmodus** – Vollbild, Ton, Steuerung und Beenden konsistent.
- [ ] **ALO-190 · C · Persönlicher Alo-Jahresrückblick** – Freigegebene Aktivitäten zu animiertem Rückblick.
- [ ] **ALO-191 · X · Schnellere Startzeit** – Medianer Kaltstart 20 % schneller als gemessene Ausgangsversion.
- [ ] **ALO-192 · X · Intelligentes Vorladen** – Häufig genutzte Bereiche schneller, keine privaten Inhalte vorladen.
- [ ] **ALO-193 · X · Offline-Verfügbarkeit** – Persönliche Entwürfe und unterstützte Kernfunktionen offline.
- [ ] **ALO-194 · X · Universelle Wiederherstellung** – Unterbrochene Eingaben und Trainings nach Neustart fortsetzen.
- [ ] **ALO-195 · X · Zentrale Geräteverwaltung** – Aktive Sitzungen erkennen und einzeln widerrufen.
- [ ] **ALO-196 · X · Vollständiger Datenschutzexport** – Eigene unterstützte Daten gesammelt herunterladen.
- [ ] **ALO-197 · X · Lovable-Sicherheitsabgleich** – Alle verfügbaren Befunde mit Status, Nachweis, Verantwortlichem.
- [ ] **ALO-198 · X · Automatisierte Mobile-Abnahme** – Kernabläufe auf Smartphone, Tablet, Desktop testen.
- [ ] **ALO-199 · J · Zentrale Produktqualitätsübersicht** – Geprüfte Builds, Fehler, Aufgaben und Freigaben.
- [ ] **ALO-200 · J · Alo-Gesamtabnahme** – Integrations-, Datenschutz- und Gerätetests aller freigegebenen Funktionen.

Dieses Dokument ist der neue 2027-Arbeitsbestand; bestehende docs/AI-ROADMAP.md und ältere Roadmaps bleiben unverändert. Nach Integration der laufenden überlappenden PRs dort verlinken.
