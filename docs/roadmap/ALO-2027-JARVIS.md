# ALO 2027 – Arbeitsauftrag Jarvis

Produktlogik, Mira, Integration und Gesamtabnahme. 67 eindeutig zugewiesene Punkte. Status zunächst offen/Abgleich; Änderungen nur in diesem Arbeitsbranch. Herausgeber: Jarvis im Auftrag von Hendrik, keine Behauptung, dass Jarvis die Arbeit bereits übernommen hat.

## Start
ALO-018, ALO-021, ALO-023; Stockfish #912 abschließen; ALO-199 Qualität/PR-Status. Shared contracts vor UI-Arbeit abstimmen.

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
- [ ] **ALO-018 – Bewegungsintensität**: Aus, Dezent und Dynamisch in Einstellungen.
- [ ] **ALO-021 – Persönliche Tagesübersicht**: Termine, Aufgaben und Trainingsziele gemeinsam.
- [ ] **ALO-023 – Intelligente App-Vorschläge**: Eigene lokale Nutzung.
- [ ] **ALO-025 – Frei konfigurierbare Widget-Seiten**: Mehrere persönliche Seiten speichern.
- [ ] **ALO-030 – Flexible Dock-Profile**: Eigene Dock-Zusammenstellungen wechseln.
- [ ] **ALO-034 – Fokusmodus erweitern**: Timer, erlaubte Apps, Ablenkungsfilter konfigurierbar.
- [ ] **ALO-037 – Persönliche Suchfavoriten**: Häufige Suchtreffer anheften.
- [ ] **ALO-039 – Gerätespezifische Layouts**: Smartphone und Tablet passende Anordnungen.
- [ ] **ALO-041 – Persönliches Mira-Profil**: Ansprache, Sprache, Antwortstil bestimmbar.
- [ ] **ALO-043 – Erinnerungsvorschläge**: Vor dauerhaftem Speichern persönlicher Infos fragen.
- [ ] **ALO-048 – Gesprächszusammenfassungen**: Lange Chats auf Wunsch zusammenfassen.
- [ ] **ALO-049 – Sprachunterhaltung**: Vollständiger Sprachdialog auf unterstützten Geräten.
- [ ] **ALO-052 – Antwortvarianten**: Alternativen erzeugen und vergleichen.
- [ ] **ALO-054 – Intelligente Folgefragen**: Höchstens drei passende optionale Folgeaktionen.
- [ ] **ALO-056 – Dokumentenarbeitsbereich**: Freigegebene Dokumente bearbeiten und zusammenfassen.
- [ ] **ALO-057 – Bildverständnis**: Unterstützte Anbieter analysieren ausdrücklich gewählte Bilder.
- [ ] **ALO-059 – Offline-Grundfunktionen**: Lokale Suche, Notizen, einfache Befehle ohne Anbieter.
- [ ] **ALO-061 – Natürlichsprachliche Navigation**: Öffne mein Training führt direkt dorthin.
- [ ] **ALO-062 – Aufgaben per Gespräch**: Nach Bestätigung echte Aufgabe.
- [ ] **ALO-063 – Termine per Gespräch**: Datum, Uhrzeit und Titel vor Speicherung sichtbar.
- [ ] **ALO-064 – Erinnerungen per Sprache**: Erstellen und ändern.
- [ ] **ALO-065 – Persönliche Tagesplanung**: Bearbeitbarer Plan aus freigegebenen Infos.
- [ ] **ALO-066 – Wochenplanung**: Aufgaben, Training und freie Zeit gemeinsam.
- [ ] **ALO-067 – Trainingsplanung**: Speicherbare Vorschläge mit Übungen und Pausen.
- [ ] **ALO-068 – Nachrichtenvorschläge**: Entwürfe in Nexus übernehmen.
- [ ] **ALO-075 – Persönlicher Morgenbericht**: Optional wichtige Infos bündeln.
- [ ] **ALO-076 – Persönlicher Abendbericht**: Erledigtes und offene Aufgaben zusammenfassen.
- [ ] **ALO-082 – Emoji-Reaktionen**: Hinzufügen, wechseln, entfernen.
- [ ] **ALO-086 – Sprachnachrichten**: Aufnahme, Vorschau, Abbruch, Versand.
- [ ] **ALO-090 – Nachrichtenfavoriten**: Persönlich gespeichert.
- [ ] **ALO-091 – Angeheftete Nachrichten**: Berechtigte Mitglieder können anheften.
- [ ] **ALO-097 – Gruppenumfragen**: Abstimmen und Ergebnisse nachvollziehen.
- [ ] **ALO-098 – Gemeinsame Chat-Aufgaben**: Nachrichten in zugewiesene Aufgaben umwandeln.
- [ ] **ALO-104 – Persönliche Statusmeldungen**: Teilimplementiert: freiwillig veröffentlichter Freundesstatus (1/4/24 Stunden serverseitig), Löschen und tatsächlicher Readback, nur bestätigte Freunde; anonymer, unberechtigter, abgelaufener und ehemaliger Freundzugriff isoliert abgewiesen. SQL separat inaktiv; ALO-118-Blockierregeln, DB-Freigabe, Gerätepaar und CI offen.
- [ ] **ALO-105 – Freundesgruppen**: Kontakte privaten Gruppen zuordnen.
- [ ] **ALO-106 – Gemeinsame Tagesziele**: Freunde nehmen gemeinsames Ziel ausdrücklich an.
- [ ] **ALO-108 – Gemeinsame Trainingsplanung**: Zwei Nutzer stimmen Termine ab.
- [ ] **ALO-112 – Gemeinsame Sammlungen**: Freigegebene Links, Apps, Notizen bündeln.
- [ ] **ALO-114 – Club-Challenges**: Gemeinsame Ziele verfolgen.
- [ ] **ALO-115 – Club-Kalender**: Berechtigte Mitglieder verwalten Ereignisse.
- [ ] **ALO-116 – Gemeinsame Spieleabende**: Einladungen führen zur richtigen Spielrunde.
- [ ] **ALO-117 – Freunde direkt herausfordern**: Annehmen, ablehnen, zurückziehen.
- [ ] **ALO-124 – Schlafübersicht**: Fehlende Messwerte als fehlend kennzeichnen.
- [ ] **ALO-125 – Erholungsübersicht**: Messwerte und Berechnungsgrundlagen sichtbar.
- [ ] **ALO-126 – Persönliche Belastungstrends**: Trainingswochen vergleichen.
- [ ] **ALO-128 – Eigene Übungen**: Name, Einheit und Zielmuskelgruppe definieren.
- [ ] **ALO-130 – Adaptive Trainingsvorschläge**: Dokumentierte Leistung und Nutzerziele berücksichtigen.
- [ ] **ALO-133 – Supersätze**: Mehrere Übungen zu Serie verbinden.
- [ ] **ALO-145 – Wöchentliche Herausforderungen**: Klarer Zeitraum, nachvollziehbarer Fortschritt.
- [ ] **ALO-146 – Mehrstufige Challenges**: Teilziele einzeln speichern und werten.
- [ ] **ALO-148 – Saisonpass ohne Kaufzwang**: Nur bestätigte Saisonereignisse.
- [ ] **ALO-155 – Revanche-Funktion**: Eigenständige neue Runde.
- [ ] **ALO-156 – Turniermodus**: Privater Turnierbaum.
- [ ] **ALO-161 – Personalisierter Marketplace**: Lokal gewählte Interessen berücksichtigen.
- [ ] **ALO-164 – Persönliche Wunschliste**: Kontogebundene Vormerkungen.
- [ ] **ALO-166 – Versionshistorie**: Änderungen vor Update erkennbar.
- [ ] **ALO-170 – Mira-App-Generator erweitern**: Beschreibung ergibt validierte bedienbare App-Vorschau.
- [ ] **ALO-171 – Persönliche App-Vorlagen**: Checklisten, Tracker und Rechner als Vorlage speichern.
- [ ] **ALO-173 – Persönliche Finanzübersicht**: Einnahmen/Ausgaben lokal kategorisieren und exportieren.
- [ ] **ALO-175 – Persönlicher Kalender**: Termine, Aufgaben und Training gemeinsam.
- [ ] **ALO-176 – Gewohnheitstracker**: Flexible Wochentage.
- [ ] **ALO-177 – Wissenssammlung**: Notizen, Links, eigene Dokumente thematisch verbinden.
- [ ] **ALO-178 – Lernkarten-App**: Lernfortschritt und Wiederholungsintervalle speichern.
- [ ] **ALO-186 – Schachtraining**: Lokale Analyse, Stellungseditor, Trainingsaufgaben nachvollziehbar.
- [ ] **ALO-187 – Gemeinsame Minispiele**: Teilimplementiert: private Drei-gewinnt-Runde für bestätigte Freunde, Einladung/Annahme, serverseitig geprüfte Zugfolge und Ergebnis, Revisionsschutz, sichtbares Panel mit Aktualisierung alle fünf Sekunden; isolierte DB-Tests bestanden. Separater inaktiver Datenbankentwurf, Freigabe und echte Geräteabnahme offen.
- [ ] **ALO-199 – Zentrale Produktqualitätsübersicht**: Geprüfte Builds, Fehler, Aufgaben und Freigaben.
- [ ] **ALO-200 – Alo-Gesamtabnahme**: Integrations-, Datenschutz- und Gerätetests aller freigegebenen Funktionen.

## Integration
- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.

## Arbeitsnachweis 28.12.2026

- ALO-199 **Teilimplementierung / lokal getestet:** Leitstelle zeigt per explizitem Abruf für eine PR-Nummer die sechs tatsächlichen CI-Jobs auf dem aktuellen Commit. Unbekannte, geänderte oder fehlende Prüfungen bleiben nicht grün; Freigabe und Live getrennt. Fünf isolierte Tests mit synthetischen GitHub-Antworten bestanden. Reale GitHub-Abrufe aus der produktiven Adminansicht, Geräteabnahme und vollständige CI offen. Kein Häkchen für den ganzen Auftrag.
- ALO-186: bestehender #912 lokal im ESM-Projekt reproduzierter CI-Fehler behoben; unveränderte Stockfish-WASM-Dateien in isoliertem CommonJS-Test ausgeführt, 5/5 grün, neuer Head 8938116294e65bee9e8da86312a81cedf98a5605; CI noch offen. Keine vollständige Trainingsabnahme.
- ALO-018: Codex arbeitet bereits an der gemeinsamen Einstellung in seinem vorhandenen Auftrag; Jarvis übernimmt Integration/Abnahme und bearbeitet nicht dieselben Dateien parallel.

- ALO-164 **Teilimplementierung / lokal getestet:** Bestehende konto- und backendgebundene Merkliste erweitert: kompakt einklappbar, persönliche Reihenfolge, direktes Entfernen, separate Beschriftungs-IDs statt Kollision mit Katalog, Tab-/Fokus-Aktualisierung, installierte Apps weiterhin ausgeblendet. Zwei gezielte Tests (synthetische getrennte Konten, reload und Quellenverträge) bestanden. Vollständige Browser-/Geräte-/CI-Abnahme offen; kein Cloud-Sync behauptet.

- ALO-161 **Implementiert / kleine Funktionstests bestanden:** lokale, freiwillig auswählbare Interessen (Fitness/Sport, Spiele, Organisation, KI/Kontakte), kontogebunden, explizit abwählbar, aus tatsächlich vorhandenen und nicht installierten Katalog-Apps. Leere/ungültige Auswahl und Speicherausfall behandelt. 4/4 gezielte Tests, strikte Helper-TS und TSX-Syntax grün. Keine Analyse persönlicher Inhalte, keine Cloud oder Kosten. Endabnahme gemeinsam mit dem gesamten Jarvis-Paket.

- ALO-166 **Implementiert für den vorhandenen Katalog / kleine Funktionstests bestanden:** lokale, konto-/backendgebundene Versionshistorie (max. 5 tatsächlich gesehene Katalogfassungen je App), Änderungen an Name, Beschreibung und angegebenen Berechtigungen erkennen; keine doppelten Einträge oder erfundenen Veröffentlichungstermine. Bestehende installierte Programmversionen werden nicht behauptet. 4 gezielte Tests plus 4 Interessenregressionen bestanden, strikte Helper-TS und TSX-Syntax geprüft. Dynamische echte Update-/Berechtigungsfreigabe wird mit Codex ALO-168 abgestimmt; Gesamtabnahme am Ende.

- ALO-176 **Implementiert / kleine Funktionstests bestanden:** Gewohnheiten mit individuell wählbaren Wochentagen bei Erstellung und nachträglicher Änderung ab morgen. Freie Tage zählen nicht als offene oder erledigte Aufgaben; Streak berücksichtigt geplante Tage und echte Haken. Historische Pläne und Haken bleiben erhalten; lokale Speicherung/Backup unverändert. Tageswechsel nach Fokus und im 60-Sekunden-Takt. Drei gezielte Tests, strikte Helper-TS und TSX-Syntax grün. Gesamtabnahme am Ende.

- ALO-041 **Implementiert / kleine Funktionstests bestanden:** Miras vorhandene Sprache und Antwortlänge um ausdrückliche Ansprache (Du, Sie, neutral) und Ton (freundlich, direkt, professionell) erweitert, feste Auswahl plus lokale Vorschau ohne KI-Aufruf. Nur normale Chatantworten über bestehenden normalisierten Promptpfad, keine freien Anweisungen oder privaten Namen. Speichern/Einzelreset mit vollständigem Vergleich und Konto-Epochensperre. 2 neue Tests plus 2 bisherige Reset/Vorschau-Tests grün; strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-021 **Implementiert für die vorhandene Tagesübersicht / kleine Funktionstests bestanden:** kompaktes Tagespanel mit tatsächlich eingetragenen verbleibenden Stunden, aktiven/fälligen Arbeitsbereich-Aufgaben und geladenem Liegestützziel, gemeinsamer Einstieg in Aufgaben und Training. Account-/Epochengrenze, Tageswechsel, leere oder nicht verfügbare Daten getrennt. Drei gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Allgemeine einmalige Kalendertermine werden mit ALO-063/175 ergänzt; Gesamtabnahme am Ende.

- ALO-037 **Implementiert für Katalogtreffer / kleine Funktionstests bestanden:** bis zu 12 persönliche Suchfavoriten anheften/lösen, leere Suche zeigt vorhandene Pins mit direkten bestehenden Öffnungsaktionen; Konto-/Backend-Speicherung, Refresh bei Fokus und Tabwechsel. Ausschließlich erlaubte aktuelle öffentliche Katalog-Identitäten gespeichert, kein privater Suchtext, kein Admin-Pin oder private Nachrichten. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Private Treffer erst mit Codex-Suchberechtigungen (ALO-036) kontrolliert erweitern; Gesamtabnahme am Ende.

- ALO-023 **Implementiert / kleine Funktionstests bestanden:** Dashboard-Vorschläge aus lokal aufgezeichneten App-Öffnungen der letzten 30 Tage, maximal zwei häufig genutzte bekannte Standard-Apps; vorherige Recents zählen als genau eine Beobachtung. Konto-/Backend-Grenze, zeitliche und Mengenbegrenzung, Vergessen entfernt auch die Nutzungsbasis; kein Auslesen privater Inhalte. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-034 **Implementiert für den Alo-Arbeitsbereich / kleine Funktionstests bestanden:** konfigurierbarer Fokus-Timer 15/25/45/60/90 min, gewählte App-Schnellzugriffe nur im Fokus, optionaler echter Filter für die Chat-Vorschau der Tagesübersicht (kein neues Laden während aktiv), Konto-/Deadline-Grenzen, bestehende 25-min-Timer weiterhin gültig. Stoppen/Neustart erhalten Einstellungen; kein systemweiter App-Blocker oder Änderung von Benachrichtigungsrechten. 4 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-054 **Implementiert / kleine Funktionstests bestanden:** bis zu drei optionale kontextbezogene Folgeaktionen nach normaler abgeschlossener Mira-Antwort, lokale feste Kategorien und deutsche/englische Prompts. Auswahl füllt nur leeren Entwurf; kein automatischer Versand, kein zusätzlicher Provider-Aufruf, keine kopierten privaten Nachrichten, Entwürfe/Anhänge bleiben geschützt. Beide Chatlayouts. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-061 **Bestehende natürliche Navigation verbessert und lokal geprüft:** direkte deutsche/englische Anrede inkl. Besitzform („Öffne mein Training“), Verneinungen führen nicht zu Klicks; mehrere unterschiedliche Ziele werden ausdrücklich als nicht eindeutig behandelt, exakte App-Namen und bestehende private App-Zuordnung bleiben. Drei neue plus vierzehn bestehende Tests grün (17/17), strikte Helper-TS. Gesamtabnahme am Ende; kein echter Browser- oder Anbieteraufruf in diesen Tests.

- ALO-062 **Lokaler Aufgabenvorschlag implementiert / gezielte Tests bestanden:** explizite deutsche und englische Aufgabenbefehle mit optionalem ISO-Datum werden ohne Anbieteraufruf als bestehende Bestätigungskarte angezeigt. Erst der Klick speichert echte Aufgabe; fremdes Konto oder veraltete Kontositzung werden abgewiesen. 2 neue lokale Tests grün. Gesamtabnahme am Ende.

- ALO-124 **Vorhandene Schlafübersicht ergänzt:** die vorhandene fehlend/Null-Dauer-Unterscheidung bleibt erhalten, jetzt zusätzlich sieben Tageswerte mit klarer fehlender Dauer/fehlender Bewertung in einer kompakten Detailansicht.
- ALO-125 **Erholungsübersicht implementiert:** nachvollziehbares Mittel für manuell erfasste Schlafdauer und subjektive Schlafqualität getrennt, je eigener Nenner und Datenquelle; keine künstliche Gesundheitsdiagnose oder Erholungspunktzahl. Zwei gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-059 **Offline-Grundfunktionen weiter ausgebaut:** ausdrückliche lokale Aufgaben- und Notizbefehle in Deutsch/Englisch, bestätigte echte Schnellablage/Task-Speicherung, ungültige lokale Eingaben werden nicht an einen KI-Anbieter weitergeleitet. Bereits vorhandene lokale Produktfragen, Navigation und öffentliche Suche bleiben. Drei gezielte Parser-/Speichertests grün; vollständige Offline-Browser-/Integrationsabnahme am Ende.

- ALO-175 **Persönlicher Kalender erweitert:** echte kontogebundene lokale Termine mit Datum und Uhrzeit, Tagesauswahl, Erstellen, Bearbeiten, bestätigtes Entfernen, Schutz gegen doppelte Einträge und Kontowechsel. Fällige Aufgaben am gewählten Datum neben Terminen; bestehende Tagesübersicht mit wirklichem Trainingsziel und Stundenplan direkt darüber. Weitere gemeinsame Trainings-/Kalenderintegration und Gesamtabnahme am Ende. Keine Cloud-Synchronisation behauptet.
- ALO-063 **Termin per Mira implementiert:** ausdrücklicher deutscher/englischer Befehl mit eindeutigem ISO-Datum und Uhrzeit, visuelle Karte zeigt Titel, Tag, Zeit und lokalen Speicherort; erst explizite Bestätigung schreibt in den persönlichen Kalender. Ungültige Eingaben bleiben lokal. 3 neue Kalender-/Schema-Tests plus 3 bestehende Mira-Tests grün.

- ALO-066 **Wochenplan erweitert:** Montag bis Sonntag zum gewählten Tag, echte fällige offene Aufgaben und persönliche Kalender-Einträge; Training, Freizeit und Aufgabenzeit bewusst als eigene manuelle Planungskategorien. Datumsauswahl führt zur bearbeitbaren Tagesansicht; keine erfundene freie Zeit oder gemessene Trainingsleistung. Eine zusätzliche Wochen-/Jahresgrenzen-Regression, insgesamt 7 gezielte Kalender/Mira-Tests grün. Mira-gestützte Tagesplanung und umfassender Trainingsabgleich bleiben offen.

- ALO-065 **Mira-Tagesplanung implementiert:** ausdrücklicher Befehl, Quellen Kalender/Aufgaben je freiwillig wählen; echte lokale Termine, offene Fälligkeiten und auswählbare Aufgabenzeit. Nutzer setzt Uhrzeit und bestätigt echte Speicherung oder bearbeitet bestehenden Planblock; Schutz gegen Konto-/Datenwechsel, keine automatische Belegung oder freigegebene Daten an Anbieter. Trainingsdaten in Form ausdrücklich eingetragener Kalender-Trainings, weitergehende Integration offen.
- ALO-075 **Optionaler Morgenbericht:** auf ausdrückliche Anfrage, lokale freigegebene Kalender- und Aufgabendaten, offene Fälligkeiten, keine erfundenen Daten. Antwortkarte persistiert nur Modus/Datum, nicht persönliche Inhalte; kein autonomer Versand. Optionale regelmäßige Zustellung bleibt offen.
- ALO-076 **Abendbericht implementiert:** tatsächliche abgeschlossene Aufgaben nur bei belegt gespeichertem Abschlussdatum; überfällige/undatierte/wartende Aufgaben getrennt, Termine nur als Planung statt Anwesenheitsbeleg. 2 neue gezielte Tests, insgesamt 9 grün; strikte Helfer-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-173 **Persönliche Finanzübersicht implementiert:** im Plus-Menü unter Werkzeuge, manuell erfasste Einnahmen/Ausgaben in EUR, Ganzzahl-Centbeträge, Monatsfilter, tatsächliche Kategoriesummen und CSV-Export mit Tabellenformel-Schutz, explizit bestätigtes Entfernen. Keine Bankanbindung, keine behaupteten echten Kontostände oder Finanzempfehlungen, kontogebunden lokal.
- ALO-178 **Lernkarten implementiert:** eigene Stapel, Vorderseite/Antwort, Aufdecken vor Bewertung, Wiederholungstermin aus expliziter Bewertung, reale Wiederholungszahlen und fällige Karten, keine XP-Vergabe. Kontowechsel-/stale Review-Schutz, bestätigte Entfernung, getrennte lokale Speicher. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft; Gesamtabnahme am Ende.

- ALO-177 **Wissenssammlung erweitert:** vorhandene Sammlungen/Tags ergänzt um explizite Verweise zwischen eigenen Notizen, Links und Dokumenten, Rückverweise und direktes Öffnen innerhalb der Ablage. Nur Konto-eigene Capture-IDs, keine Kopien privater Inhalte oder neue Freigaben, kein Link zu Tasks/anderen Konten, fehlende Konflikte bleiben unbekannt, nur bestätigte gelöschte Verweise bereinigbar. 1 gezielter Konto-/Verweis-Test, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-048 **Gesprächszusammenfassung erweitert:** in beiden Mira-Layouts freiwillige lokale Textauszüge mit echten Nachrichtenanzahlen und klarer Kürzungsangabe; explizit angeforderte KI-Zusammenfassung über vorhandenen Anbieter, begrenzten Textverlauf und separate Offenlegung. Keine zusätzlichen App-Daten, Memory-, Web- oder Pointer-Aktivität; keine echte Anbieteranfrage in Tests.
- ALO-052 **Antwortvarianten implementiert:** kürzer, ausführlicher oder andere Perspektive auf ausdrücklichen Klick; Original bleibt als reguläre Nachricht erhalten, direkte Original-/Variantenansicht nur für tatsächlich vorhandene aufeinanderfolgende Antworten. Keine Aktionskarten, neue Berechtigungen oder automatischer Anbieteraufruf. Anbieterlimits bleiben unverändert.
- ALO-043 **Erinnerungsvorschläge implementiert:** nur explizite Merke-dir-Wünsche oder eng eingegrenzte Antwortpräferenzen aus eigenem aktuellen Entwurf/letzter Nachricht; Anzeige und Speicherung erst nach eigener Auswahl, aktiviertes Gedächtnis erforderlich, keine automatische Aktivierung, Duplikat- und Konto-/Epochenschutz, kein stilles Verdrängen bei vollem Speicher. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-064 **Erinnerungsbefehle implementiert:** sprachfreundliche explizite Befehle (heute/morgen, ISO-/deutsches Datum, klare Uhrzeit) über bestehenden Mira-Sprach-/Texteingabepfad, Vorschau von Titel und Zeit, echte Task-Geräteerinnerung erst nach Bestätigung. Ändern nur für ausdrücklich gewählte eigene offene Aufgabe, alte Reminder-Fingerprint und Kontoepoch, Frist unverändert. Tatsächlicher Browser-Berechtigungsstatus und keine Hintergrundzustellungszusage; kein echter Mikrofon-/Gerätetest in diesem Paket.
- ALO-068 **Bestehende Nexus-Entwurfsübergabe erweitert:** ausgewählten Mira-Text vor Übergabe separat editieren/zurücksetzen, genaue Vorschau, bestehender Entwurf nur nach Anhängen/Ersetzen, keine automatische Nachricht. Stale Konto-Epoch (auch A→B→A), Vorschau, Raum und neuer Entwurf geschützt. 2 gezielte gemeinsame Tests, strikte Helper-TS und TSX-Syntax geprüft; Gesamtabnahme am Ende.

- ALO-025 **Widget-Seiten:** Standard-Dashboard bleibt unverändert gespeichert; bis zu fünf aktive eigene Widget-Seiten mit unabhängigen vorhandenen DashboardGrid-Anordnungen (lokale Konto-ID und Seiten-ID), anlegen/wechseln/archivieren/wiederherstellen ohne Löschen alter Layoutdaten.
- ALO-030 **Dock-Profile:** bis zu sechs benannte gespeicherte Pin-Reihenfolgen, explizit anwenden oder bestätigt entfernen, keine App-Löschung und gemeinsame Ordnerinhalte, bestehende Standardmigration/Festplatz erhalten. Speicherung zusammen mit dem bestehenden kontogebundenen Dock-Layout.
- ALO-039 **Geräteanordnungen:** freiwillig getrennte kleine/breite Bildschirm-Profile für Dock und Widget-Seiten; gemeinsame Anordnung bleibt erhalten. Widget-Kopie vorhandener gespeicherter Layouts bei einmaliger Aktivierung ausschließlich bei fehlendem Ziel; keine Überschreibung vorhandener Geräte-Layouts. Konto-/Geräte-Lokalität transparent, nicht echte Geräte-Sync. 3 neue und 3 vorhandene Dock-Tests grün; strikte Helper-TS und TSX-Syntax geprüft. Gesamtabnahme am Ende.

- ALO-126 **Belastungstrends:** Vergleich zweier vollständig abgelaufener Kalenderwochen je Fokusübung, nur vorhandene dokumentierte Einheiten, unbekannte/fehlende Werte ausdrücklich fehlend, Einheiten nicht gemischt. Keine medizinische Belastungsschätzung.
- ALO-128 **Eigene Übungen:** lokaler Name, Einheit und gewählte Zielmuskelgruppe, eigene kontogebundene Definitionen mit Duplikatschutz und bestätigtem Entfernen; keine unautorisierte offizielle Übung, Sensor- oder XP-Anbindung.
- ALO-130 **Persönlicher Vorschlag:** vorhandene Fokusübung/Ziel und mindestens zwei tatsächlich dokumentierte jüngere Werte; keine Erhöhung über niedrigsten Wert, optionaler kleiner Technikblock, bei erreichtem Ziel Ruheoption. Nutzer bestätigt und speichert selbst, kein erfundener Leistungswert.
- ALO-133 **Supersätze:** mehrere vorhandene oder eigene Übungen zu einer lokalen Serie verbinden, eigene Runden, Werte, Pause, Speicherung/Bearbeitung und tatsächlicher lokaler Ablauf mit ausdrücklich markierten Schritten. Kein automatisch absolviertes Workout, keine XP.
- ALO-067 **Mira-Trainingsplan speichern:** bestehende validierte Vorschlagskarte ergänzt um bestätigtes Speichern mit Übung, realer Einheit, Sätzen und Pausen in eigenen Trainingsplänen (beide Layouts), Konto- und Duplikatschutz. 3 gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft; Gerätesitzung/Gesamtabnahme am Ende.

- ALO-049 **Vorhandenen Sprachdialog erweitert / simulierte Browser-Tests:** Miras kontogewählte deutsche oder englische Antwortsprache gilt jetzt auch für Erkennung und lokale Sprachausgabe, einschließlich erneuter Erkennung nach Antworten. Vorhandene Unterbrechung, expliziter Mikrofonstart und verspätete Event-Abwehr bleiben erhalten. Elf Sprachdialogtests (eins neu) bestanden; reale Mikrofon-, Anbieter- und Geräteabnahme bleibt offen.
- ALO-056 **Teilimplementierung:** ausdrücklich ausgewählte TXT-/Markdown-Dokumente im Composer lokal öffnen, bearbeiten, verwerfen oder als Kopie übernehmen; Original unverändert, validierte Dateigrenzen, Kontowechsel-/Auswahlprüfung. Zusammenfassungsaktion für ausgewählte Dokumente füllt ausschließlich den Entwurf, kein automatisches Senden. Gemeinsame Cloud-Dokumentbearbeitung und Vollabnahme offen.
- ALO-057 **Vorhandenes Bildverständnis erweitert:** ausdrücklich gewählte Bilder erhalten eine passende Analyse-Schnellaktion in beiden Composer-Layouts; nur als bearbeitbarer Prompt, bestehende Gemini-Berechtigung, Dateivalidierung und expliziter Sendepfad bleiben. Keine Provider-Ausweitung oder zusätzlichen Kosten. Drei gezielte Workspace-/Sprach-Einstellungs-Tests und elf Sprachdialogtests (14/14) bestanden; echte Bildanalyse mit unterstütztem Anbieter noch zu verifizieren.

- ALO-170 **Vorhandenen validierten App-Generator im Playground weiterentwickelt:** reale deterministische Funktionsprüfung zeigt Anzahl bedienbarer Elemente, registrierte Aktionen und konkrete strukturelle Warnungen; Testeingaben lassen sich durch Remount der isolierten Vorschau zurücksetzen. Kein künstlicher Test-Erfolg, keine neue KI-Kostenquelle, keine Veröffentlichung. Provider-/Browser- und Geräteabnahme bleibt offen.
- ALO-171 **Persönliche Vorlagen implementiert:** selbst erstellte validierte Checklisten, Tracker und Rechner unter eigenem Namen optional lokal speichern, als eigenständigen privaten Entwurf im Playground wiederverwenden, bestätigen/löschen. Keine Runtime-Eingaben, Rechte, Action-Blöcke oder automatische Installation/Veröffentlichung übernommen. 20 Vorlagen pro Konto/Gerät, Speicherfehler und Kontowechsel abgesichert. Drei gezielte Tests mit tatsächlichem Manifestvalidator und synthetischen Konten, TSX-Syntax geprüft. Gesamtabnahme am Ende. Beim Zusammenführen mit #915 müssen temporäre Gespräche die dauerhafte Entwurfs-/Vorlagenablage ausdrücklich ausschließen.

- ALO-145 **Wöchentliche Herausforderungen erweitert:** persönliche, selbst bestätigte Wochenziele im Trainingsstudio mit klaren lokalen Montag–Sonntag-Zeiträumen, Jahres-/Sommerzeitgrenzen, aktueller Woche und Historie. Kein Eingriff in die bestehenden serverseitigen Challenges, keine XP oder Ranglistenpunkte; echte gemeinsame Wettbewerbsabnahme bleibt offen.
- ALO-146 **Persönliche mehrstufige Challenges umgesetzt:** 1–8 getrennte Teilziele, einzeln abhaken/rückgängig, Datum der tatsächlichen manuellen Bestätigung und daraus berechneter Fortschritt. Alte Wochen bleiben unverändert, neues Wochenziel nach Zeitwechsel bestätigen; Entfernung nur ausdrücklich. Konto-/Epochengrenze, wiederholte identische Aktion idempotent, keine erfundenen externen Messwerte oder Belohnungen. Zwei lokale Tests, strikte Helper-TS und TSX-Syntax geprüft; Gesamtabnahme am Ende.

- ALO-156 **Privater lokaler Turniermodus umgesetzt:** K.-o.-Baum für vier oder acht selbst benannte Teilnehmer, echte Paarungen, ausdrücklich bestätigte Gewinner, Aufstieg erst bei vorliegenden Vorrundenergebnissen, Finale, Rücknahme des letzten Ergebnisses und gespeicherter Verlauf. Auf einem Gerät gemeinsam nutzbar, keine Online-Synchronisierung, automatischen Einladungen oder XP/Elo-Veränderungen. Konto-/Epochengrenze und alte Ergebnisse geschützt, bis auf ausdrücklich bestätigte Entfernung.
- ALO-117 **Bestehende echte Battle-Einladungsfunktion erweitert:** Vor dem Senden Vorschau für Empfänger, Modus und Parameter, bereits ausstehende Einladungen nicht erneut senden; neue Einstellungen oder entfernte Freundschaft blockieren eine veraltete Bestätigung. Synchrone Mehrfachklick-Sperre und Konto-Epochengrenze für Annahme, Ablehnung, Rückzug und Raumnavigation. Bestehende Serverprüfung und tatsächliche Warte-/Antwortwege bleiben unverändert. Zwei gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft; echte Zwei-Konten-Abnahme noch offen.

- ALO-105 **Private Freundesgruppen umgesetzt:** benannte Gruppen in der bestehenden bestätigten Freundesliste und in der Battle-Freundesauswahl anlegen, bearbeiten, filtern und ausdrücklich entfernen. Speicherung ausschließlich lokaler Gruppennamen und Freundes-IDs pro Konto/Backend; keine Namen/Profile Dritter kopiert, keine Freundschaften, Gruppen-Chats oder Freigaben verändert. Nur aktuell bestätigte Freunde werden angezeigt; alte/entfernte Kontakte liefern keine Inhalte. Konto-Epochengrenze, veraltete Bearbeitungen und doppelte Namen abgewiesen. Ein gezielter Test, strikte Helper-TS und TSX-Syntax geprüft. #913 hat separat Freundesjubiläum in FriendRow ergänzt, unser Patch betrifft ausschließlich Gruppensteuerung und vorherige Listenfilter; beide beim Merge erhalten. Keine gemeinsame Cloud-Gruppe oder Gerätesynchronisierung behauptet, Gesamtabnahme am Ende.

- ALO-090 **Persönliche Nachrichtenfavoriten umgesetzt:** im bestehenden Nachrichtenmenü unabhängig von Raumpins merken/lösen, in Chat-Info nur tatsächlich aktuell autorisierte und geladene Nachrichten zeigen; bei älteren Referenzen den vorhandenen Verlauf laden, direkt zur Nachricht springen, endgültig nicht verfügbare Referenzen nur nach Bestätigung entfernen. Kontogebundene lokale IDs mit Backend-/Raum-/DM-/Epochengrenze, keine Inhaltskopien oder Cloud-Sync. Ein gezielter Test grün; vollständige Browser-/Geräteabnahme am Ende. #913/#915 haben ebenfalls Chat-Dateien geändert: separate kleine Favoriten-Komponenten und Menü-/Chat-Info-Anschlüsse beim Merge erhalten.
- ALO-097 **Vorhandene echte öffentliche Raumumfragen verbessert:** eindeutige Antwortmöglichkeiten mit stabilen Indexen, gültige geladene Stimmen je Teilnehmer einmal zählen, widersprüchliche/ungültige Stimmen nicht als gültig behandeln. Fehlende Daten nicht als 0 darstellen, eigene Wahl, nachvollziehbare Anteile und automatische Aktualisierung im sichtbaren geöffneten Raum. Konto-/Raum-Epochengrenzen und Mehrfachklick-Sperre. Zwei gezielte Tests, strikte Helper-TS und TSX-Syntax geprüft. Bestehende Cloud-Raumrechte unverändert; echte neue private Gruppen/RLS und Zwei-Konten-Abnahme noch offen, keine lokale Simulation als Mehrspielerumfrage behauptet.

- ALO-082 **Vorhandene Nexus-Reaktionen erweitert:** Auswahl/Wechsel/Entfernung anhand tatsächlich geladener Reaktionen und anschließender Server-/lokaler Bestätigung; neue Auswahl erst hinzufügen, dann frühere eigene Auswahl entfernen. Keine fremden Reaktionen verändert. Synchrone Mehrfachklick-Sperre pro Nachricht, Kontoepoch/Chat-Wechsel und verspätete Antworten geschützt; bei unvollständiger Bestätigung sichtbarer Fehler statt optimistischer Falschmeldung. Drei gezielte Tests; TSX-Syntax geprüft. Der Wechsel über bestehende einzelne Backend-Mutationen ist nicht atomar; gleichzeitige geräteübergreifende Änderungen und echte Zwei-Konten-Abnahme bleiben zu prüfen. Keine Migration oder Freigabe.

- ALO-086 **Teilimplementierung Raum-Audio:** unterstützte Browser erfassen nach ausdrücklichem Mikrofonstart eine bis zu 45 Sekunden lange Audiodatei (maximal 1 MB). Stoppen, Verwerfen, lokale Abhörvorschau und ausdrücklich in den bestehenden Raumdatei-Entwurf übernehmen; anschließende Freigabe über vorhandene Raum-Bestätigung, keine automatische Übertragung. Audio in Raumdateien abspielbar, sichere MIME-/Größenprüfung, Tracks und Objekt-URLs beim Verwerfen bzw. Verlassen freigeben, verspätete Mikrofonberechtigung nach Konto-/Raumwechsel verwerfen. Zwei gezielte Helper-Tests, strikte Helper-TS und TSX-Syntax geprüft. Öffentlicher Nexus-Raum, keine private Chat-Sprachnachricht; geschützter Direktnachrichten-/Gruppen-Upload und echte Mikrofon-/Zwei-Geräte-Abnahme offen.

- ALO-098 **Teilimplementierung gemeinsamer Aufgabenvorschläge:** aktuell geladene Textnachricht ausschließlich aus tatsächlich geöffnetem öffentlichen Cloud-Raum nach konkreter Vorschau als eigenständige Raum-Info/Aufgabenvorschlag speichern; keine Direktnachrichtenkopie, keine automatische Zuteilung. Deterministische ID aus Raum, Absender der Vorschlagsaktion und Nachricht; Wiederholung/verspätete Antwort und Konto-/Raumwechsel abgesichert. Teilnehmer können den Vorschlag ausdrücklich als eigene Aufgabe übernehmen, ohne vorhandene erledigte Aufgaben zurückzusetzen. Private Mitgliedschaft und echte gegenseitige Zuweisung bleiben offen.
- ALO-108 **Teilimplementierung gemeinsamer Trainingsabstimmung:** öffentlich sichtbarer Nexus-Raumtermin mit Typ gemeinsames Training und tatsächlichem Datum/Uhrzeit; Teilnahme als persönliche Aufgabe übernehmen. Keine Weitergabe von Trainingswerten/Gesundheitsdaten, keine automatische Buchung; private Zweier-Freundesplanung bleibt offen.
- ALO-115 **Teilimplementierung Raum-Kalender:** chronologisch sortierte vorhandene Raumtermine, Filter für kommende Termine, ungültige Daten sichtbar als nicht verfügbar, Aktualisierung im sichtbaren Bereich. Jede Übernahme in die Tagesübersicht ausdrücklich; bestehende Aufgaben nicht überschrieben. Echte private Club-Mitgliedschaft/Berechtigung bleibt offen.
- ALO-116 **Teilimplementierung Spieleabend:** strukturierte Raumtermine mit Auswahl ausschließlich aus dem vorhandenen Alo-Spielekatalog, Spiel-Link zum richtigen Spiel; keine beliebigen URLs, keine erfundenen gemeinsamen Spielrunden. Private Einladungen und Ziel-Runden-Identität offen. Drei neue gezielte Planungs-/Idempotenztests; insgesamt zehn Nexus-Helper-Tests grün, strikte Helper-TS und TSX-Syntax geprüft. Keine neue Migration/Live-Abnahme, bestehende Raumrechte unverändert.

- ALO-114 **Club-Challenges umgesetzt auf vorhandenem Club-Feed:** Mitglieder erstellen freiwillige Ziele mit Endzeit, übernehmen sie ausdrücklich, melden eigene Erledigung oder ziehen Teilnahme zurück; sichtbarer Fortschritt aus tatsächlichen geladenen, zeitlich gültigen Mitgliedsbeiträgen. Keine automatischen Punkte, keine verifizierten Trainingsdaten behauptet. Bei unvollständiger Historie (>200) klare Warnung und Änderungen pausiert; eigene Einträge bestätigt entfernbar.
- ALO-115 / ALO-108 / ALO-116 **Erweiterte Teilabnahme:** Club-Kalender jetzt zusätzlich im tatsächlich mitgliedergeschützten Club, mit Terminarten Treffen, Training und Spieleabend, sortiert und optional vergangene Termine, erlaubte Alo-Spiele aus bestehendem Katalog direkt öffnen. Aktualisierung nur im offenen Bereich und sichtbaren Browser. Private Zweierplanung und echte gemeinsame Spielrunden noch offen.
- ALO-112 **Teilimplementierung gemeinsamer Sammlungen:** mitgliedergeschützter Clubbereich für ausdrücklich geteilte Notizen, HTTPS-Links ohne Zugangsdaten und vorhandene Alo-Spiele; keine automatische Übertragung privater Inhalte oder Ausführung von Links. Eigene Einträge nach Bestätigung entfernbar; individuelle Freigabe an einzelne Freunde und beliebige eigene Apps offen.
- Alle neuen Inhalte verwenden vorhandenes `club_posts`-Textformat mit validierter, begrenzter Versionierung (280 Zeichen), bestehende Mitgliedschaft/RLS, jeder Beitrag als echte vorhandene DB-Zeile. Keine neue Migration oder Produktionsänderung. Drei neue Helper-Tests, strikte Helper-TS und TSX-Syntax geprüft. Acht zusätzliche isolierte RLS-Prüfungen mit synthetischen Konten anhand des exakten vorhandenen Schemas 20260901075350 und der Mitgliedschaftshärtung 20260910075418 erfolgreich (Mitglied lesen/schreiben, fremde Identität/Entfernung verweigert, Nichtmitglied lesen/schreiben/selbst beitreten verweigert, nach Austritt kein Zugriff). Tatsächliche produktive RLS-Version und Geräteabnahme bleiben offen. #913 ändert Club-UI/Motion parallel; beim Zusammenführen beide Änderungen erhalten.

- ALO-106 **Gemeinsame Tagesziele, Teilimplementierung:** ausschließlich im geöffneten Cloud-Direktchat mit aktuell bestätigter Freundschaft; vor Vorschlag oder Annahme wird die Freundschaft erneut geprüft. Freiwilliger Tagesvorschlag mit Datum und Text, Annahme nur durch bestätigte Nachricht des anderen Teilnehmers im selben Chat, keine XP, kein automatisches Teilen. Bearbeitete/raumfremde/zeitlich ungültige Nachrichten zählen nicht. Bestehende Nexus-Versandwarteschlange und Teilnehmerrechte bleiben erhalten. Bei unvollständiger Historie nur tatsächlich geladene Ziele anzeigen; echter Geräte- und Synchronisationstest offen.
- ALO-186 **Integration teilweise gemergt:** Stockfish-Analyse und Stellungseditor aus #912 normal gemergt; Trainingsaufgaben und tatsächliche Lovable-Veröffentlichung noch zu prüfen.
- ALO-018 **Fremdimplementierung zur Integration:** #913 enthält das gemeinsame Motion-System; individuelle Abnahme der drei Intensitätsstufen und Zusammenführung mit #914 bleiben offen.
- ALO-155 **Fremdimplementierung zur Integration:** Revanche in #916 vorliegend, genaue CI und gemeinsame Rundenidentität noch abnehmen.

- ALO-091 **Gemeinsame Pins, Teilimplementierung:** separates Panel im geöffneten Cloud-Chat; tatsächlich synchronisierte vorhandene `messages.pinned_at`-Zeilen (RLS-Sichtbarkeit, exakter Raum/DM, maximal 50). Nur eigene geladene Nachrichten können über bestehende Autor-UPDATE-Rechte angeheftet/gelöst werden; compare-and-set gegen parallele Änderungen, bestätigte Serverantwort und erneutes Laden statt optimistischer Behauptung. Persönliche lokale Pins bleiben unverändert. Kein neues Recht und keine aktive Migration. Moderatoren-Pins fremder Nachrichten warten auf eine separat geprüfte Rollenregel. Reale Gerätesynchronisation und produktiver Schemaabgleich offen.
  - Ein neuer Helper-Test (insgesamt 14 Nexus-Tests grün), strikte Helper-TS und TSX-Syntax geprüft. Sieben isolierte RLS-Prüfungen mit synthetischen Konten anhand des exakten bestehenden `is_conversation_member`-Helpers und SELECT-/UPDATE-Prädikaten aus 20261019010000_nexus_chat_schema.sql: eigene Änderung, Wiederholung, Leserechte zweiter Teilnehmer, fremder Autor verweigert, Nichtmitglied lesen/ändern verweigert, ehemaliges Mitglied ändern verweigert. Keine Produktionsabfrage.

- ALO-148 **Kostenloser Saisonpass, sicher vorbereitete Teilimplementierung:** separates, optionales Pass-Panel mit echten eigenen bestätigten Ereignissen und fünf rein visuellen kostenlosen Meilensteinen. Inaktiver, ausschließlich lesender RPC-Entwurf in `docs/security/verified-season-pass/`, keine produktive Migration; verwendet nur die gesperrte, deduplizierte `verified_season_entries`-Quelle im aktiven UTC-Saisonzeitraum. Fehlender/verweigerter RPC oder falsches Konto liefert keine angezeigte Freischaltung. Keine Punkte, Münzen, XP oder Shop-Artikel werden vergeben; historische Werte bleiben unverändert. Unabhängige Nachweisquelle ALO-150 und separate DB-Freigabe bleiben Voraussetzungen.
  - Ein gezielter Helper-Test sowie isolierter PostgreSQL-Test mit tatsächlicher Migration 20261228121000 und inaktivem Entwurf erfolgreich: kein Kredit aus eigenem Trainingslog, kein API-Zugriff auf Nachweise, doppelte Nachweise abgewiesen, falsche Saison/anderer Teilnehmer/Future-Zeitpunkte/Anonym-/Gast-/Service-Rolle geprüft, unveränderte historische Punktetabelle. Keine echte Datenbank oder Produktionszugriff.

### Integrationsprüfung, 29.12., 05:30 CET
- ALO-200: Beide Browser-/Android-Läufe am vorherigen Stand bestanden. Vollständige Push-Regression: 3.247 bestanden, keine Fehler, drei übersprungen. Typecheck meldete drei Fehler: zu weit inferierter Einheiten-Typ und falsches Objekt beim Lesen eines Mira-Dokuments. Beides korrigiert, sechs gezielte Tests bestanden. Neuer Gesamtlauf erforderlich.
- ALO-101 / ALO-157: Separater inaktiver Datenbankentwurf für die ausdrückliche zusätzliche Freigabe je Training. Nur tatsächlich freigegebene, positive Trainingseinheiten bestätigter und nicht blockierter Freunde zählen; keine Mischung aus Wiederholungen und Sekunden, keine Ranglisten-XP, keine Nutzung historischer Profilstandards. Isolierter Datenbanktest erfolgreich. UI, gemeinsame Migration, Gerätepaarung und produktive Freigabe bleiben offen.

### Integrationsprüfung, 29.12., 06:30 CET
- ALO-200: Exakter Head 7eb70887: beide PR-/Push-Workflows vollständig grün, sechs von sechs Prüfungen; 3.248 Tests ohne Fehler, drei übersprungen (PR), Typecheck und Build bestanden. Die eigentliche Zusammenführung der beiden großen Entwürfe und reale Geräte-/Live-Abnahme stehen noch aus.
- ALO-101/157: Zusätzliche Freigabe je eigener bereits mit Freunden geteilter Trainingseinheit im Aktivitätenbereich vorbereitet. Kein automatischer Grant, ausdrückliche zweite Bestätigung für Freigabe, bestätigter Widerruf, keine XP. Konto und Authentifizierung werden vor und nach jedem Feed-/Freigabeaufruf geprüft; verspätete Ergebnisse beim Kontowechsel werden verworfen. Ältere Seiten sind gegen parallele Abfragen und doppelte Zeilen abgesichert; Fehler bleiben sichtbar. Sieben Helper-Tests und strikte Helper-TS erfolgreich. Freundesprofil und Vergleichsansicht warten auf Integration mit #913; Datenbankentwurf bleibt inaktiv.

### Integrationsprüfung, 29.12., 07:30 CET
- ALO-200: Head cd02e385, PR/Push jeweils alle drei Prüfungen bestanden. 3.255 Regressionstests bestanden, null Fehler, drei übersprungen; TypeScript, Build, Browser und Android grün.
- ALO-101/157: Extra-Freigaben werden nur nach tatsächlich verfügbarer, registriertem Konto zugeordneter Capability des separaten Schemas sichtbar. Inaktive SQL ergänzt (interne Funktionen für API-Rollen gesperrt), normaler Feed bleibt ohne Schema nutzbar. Acht lokale Helper-Tests und ein isolierter DB-Test grün; zwei zusätzliche Browser-Tests für den expliziten Widerruf, Readback und fehlende Capability vorbereitet, frische CI erforderlich. Keine Aktivierung des Entwurfs, keine Live-Veröffentlichung.
