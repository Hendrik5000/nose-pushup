# ALO 2027 – Arbeitsauftrag Codex

Backend, Sicherheit, Datenintegrität und Performance. 64 eindeutig zugewiesene Punkte. Status zunächst offen/Abgleich; Änderungen nur in diesem Arbeitsbranch. Herausgeber: Jarvis im Auftrag von Hendrik, keine Behauptung, dass Codex die Arbeit bereits übernommen hat.

## Start

ALO-019,020,191,192,197 zuerst. #897/#902 tatsächliche technische Grenzen isoliert verifizieren, keine Produktivmigration; account-bound page-cache Race prüfen.

# Arbeitsauftrag und Zuständigkeiten

Ziel: Alo als persönliches digitales Zuhause, bestehendes Design bewahren. Hendriks Masterplan vom 28.12.2026, 200 eigenständige Aufträge. Drei große **Entwurfs-PRs**, jeweils ein dedizierter Branch und eine zuständige KI; keine Überschreibung fremder Arbeit. Bestehende PRs #908–#912 werden zuerst normal integriert; Sicherheitsmigrationen getrennt vorbereiten und produktiv nur nach eigener Freigabe. Die drei Pakete sind keine Freigabe zur Produktion.

| Verantwortlich | Aufträge | Schwerpunkt                                               |
| -------------- | -------: | --------------------------------------------------------- |
| J – Jarvis     |       67 | Architektur, Integration, Produktlogik, Merge-Prüfung     |
| C – Claude     |       69 | Design, Motion, UX, Oberflächen, Spiele                   |
| X – Codex      |       64 | Backend, Sicherheit, Datenintegrität, technische Qualität |

Status: Offen / In Arbeit / Blockiert / Implementiert / Getestet / PR offen / Gemergt / Live geprüft. Kein Häkchen ohne Nachweis. Die Statusaufnahme vorhandener Funktionen läuft, daher bedeuten die offenen Zeilen nicht, dass die Funktion zwangsläufig neu ist.

**Reihenfolge:** 001–020,191–192,197; 021–040,193–194; 041–060,195–196; 061–080; 081–100; 121–140; 101–120; 141–160; 161–180; 181–190,198–200.

**Motion:** Tap 80–140 ms; Icon 150–220; Dock 180–260; Menü 180–240; Seite 240–320; App 280–380; Fortschritt 450–750; Ringe 600–900; Level 800–1400; Jahresrückblick pausier-/überspringbar. Gemeinsame Tokens, transform/opacity bevorzugen, 60 FPS auf geeigneten Referenzgeräten als Ziel, keine unsichtbaren Dauereffekte, reduzierte Bewegung respektieren, nichts blockiert Eingabe. #908 zuerst integrieren und bewerten.

**Abnahme:** 320/390 px, Tablet/Desktop, beide Farbschemata, Bildschirmtastatur, reduzierte Bewegung, Tastatur/Screenreader, leere und gefüllte Konten, Netzprobleme, Kontowechsel/Sitzungsablauf, Zugriff zweites Testkonto, wiederholte/konkurrierende Aktionen, Erhalt vorhandener Daten; vollständige Web-, Android-, Browser-CI. Keine neuen kostenpflichtigen Dienste oder automatischen kostenpflichtigen KI-Aufrufe; keine Produktionsmigration oder Veröffentlichung ohne erforderliche Freigabe. Bestehende Leistungen erhalten. #902 bleibt als dokumentierte Admin-Ausnahme unverändert; offene verifizierte Sicherheitsbefunde weiter prüfen. #897 Migration separat verifizieren.

**Laufende PRs:** #908 Health/Motion (001,008–010,121–122,124); #909 Neonhain (184); #910 Darts (185); #911 GTA Hub; #912 Stockfish (186). Nur Teilnachweise, keine automatische Abnahme. #912 Node-Regression reproduziert, Testkorrektur lokal 5/5 bestanden, neuer Commit in CI. Erst nach tatsächlichen Tests Status aktualisieren.

## Stand 28.12.2026

32 von 64 Punkten sind umgesetzt und lokal getestet. Bei 21 weiteren ist der Code fertig und bleibt ausgeblendet, bis Hendrik das Datenbankpaket in `docs/security/alo-2027/` freigibt und einspielt. 11 Punkte hängen an echten Geräten, einem zweiten Konto, einer Entscheidung, einem anderen PR oder sind nur teilweise fertig; der Grund steht jeweils dabei. Ein Häkchen heißt nicht „live geprüft“.

## Eigene Aufgaben

- [x] **ALO-019 – Automatische Leistungsanpassung**: Schwächere Geräte reduzieren aufwendige Effekte kontrolliert.
  - Lokal getestet. Automatisch bei ≤ 2 GB Speicher, ≤ 2 Kernen oder ruckelndem Scrollen; Auswahl Automatisch/Voll/Weniger unter „Meine Alo-Daten“. `src/lib/alo-effects.ts`, `tests/alo-effects.test.ts`, `tests/browser/effects.spec.ts` (320/1280 px, hell/dunkel). Offen: echtes schwaches Handy.
- [x] **ALO-020 – Motion-Qualitätsprüfung**: Kernabläufe auch mit reduzierter Bewegung vollständig.
  - Lokal getestet. Alos Schalter und die Systemeinstellung gelten in allen Wischgesten und Sprüngen. `src/lib/alo-motion.ts`, `tests/alo-motion.test.ts`, `tests/browser/effects.spec.ts`. Offen: echtes Handy.
- [x] **ALO-036 – Globale Suche ausbauen**: Apps, Aufgaben, Einstellungen, freigegebene Inhalte auffindbar.
  - Lokal getestet. Findet Apps, Einstellungen, Übungen, Ligen, eigene Aufgaben, Notizen, Mira-Chats und Nexus-Räume, auf die das Konto Zugriff hat. War vorhanden. `tests/global-search-*.test.ts`, `tests/search-recent.test.ts`.
- [x] **ALO-038 – Startseiten-Backup**: Layouts exportieren und wiederherstellen.
  - Lokal getestet. „Layout sichern/laden“ beim Anpassen der Übersicht; ungültige Dateien ändern nichts. `LayoutBackup.tsx`, `tests/alo-2027-local-history.test.ts`, `tests/browser/own-data.spec.ts`.
- [x] **ALO-040 – Kontosichere Personalisierung**: Bei Kontowechsel nur eigene Einstellungen.
  - Lokal getestet. War vorhanden: Einstellungen, Favoriten, Spielverlauf und Entwürfe je Konto; `tests/account-*.test.ts`, `tests/alo-auth-session.test.ts`. Offen: Wechsel zwischen zwei echten Konten.
- [x] **ALO-042 – Kontrollierbares Langzeitgedächtnis**: Erinnerungen einzeln einsehbar und löschbar.
  - Lokal getestet. War vorhanden: Erinnerungen einzeln sichtbar und löschbar, anfangs aus. `tests/mira-memory-*.test.ts`.
- [x] **ALO-044 – Temporäre Gespräche**: Keine dauerhaften Erinnerungen.
  - Lokal getestet. „Temporärer Chat“ im Mira-Menü: kein Verlauf, kein Entwurf, keine Erinnerungen im Auftrag; endet beim Verlassen. `src/lib/mira-temporary-chat.ts`, `tests/browser/own-data.spec.ts`. Der KI-Anbieter erhält die Fragen weiterhin.
- [x] **ALO-047 – Gesprächssuche**: Treffer führen zur Nachricht.
  - Lokal getestet. Treffer springt zur Nachricht und umrandet sie; die Suche gibt es jetzt auch in der Standardansicht. `tests/alo-2027-local-history.test.ts`, `tests/browser/own-data.spec.ts`.
- [x] **ALO-051 – Unterbrechbare Antworten**: Laufende Antworten sofort stoppen.
  - Lokal getestet. War vorhanden. `tests/browser/mira.spec.ts` („an answer can be stopped“).
- [x] **ALO-055 – Quellenübersicht**: Quellen nachvollziehbar und auswählbar.
  - Lokal getestet. Auswählbar über „Quellen“; jede neue Antwort nennt unter „Technische Details“, was wirklich mitgesendet wurde. `src/lib/mira-answer-sources.ts`, `tests/alo-2027-social.test.ts`. Ältere Antworten haben keine Angabe.
- [x] **ALO-058 – Modellübersicht**: Verfügbarkeit, Fähigkeiten, mögliche Kosten vorher sichtbar.
  - Lokal getestet. Je Modell Verfügbarkeit, Fähigkeiten und mögliche Kosten in den KI-Einstellungen. `MODEL_FACTS` in `src/lib/ai-providers.ts`, `tests/alo-2027-social.test.ts`. Die Kosten des eigenen Kontos kennt Alo nicht.
- [x] **ALO-060 – Persönlicher Datenschutzbereich**: Zeigt tatsächlich erlaubte Informationen.
  - Lokal getestet. War vorhanden: Sicherheitszentrum liest die wirklich gesetzten Freigaben. `tests/alo-security-summary.test.ts`.
- [x] **ALO-069 – Persönliche Automationen**: Wiederkehrende klar begrenzte Aktionen definieren.
  - Lokal getestet. „Automationen“ in der Tagesübersicht: legt an festen Tagen Aufgaben oder Notizen an, höchstens einmal täglich. Nur auf diesem Gerät und nur bei geöffnetem Alo. `src/lib/alo-routines.ts`, `tests/alo-2027-routines.test.ts`, `tests/browser/own-data.spec.ts`.
- [x] **ALO-070 – Automationsübersicht**: Deaktivierbar und nachvollziehbar.
  - Lokal getestet. Pausieren, Löschen, Verlauf der letzten 20 Ausführungen einschließlich Fehlern. Nachweise wie 069.
- [x] **ALO-071 – Mehrstufige Aktionen**: Betroffene Apps und Schritte vor Ausführung zeigen.
  - Lokal getestet. Bis zu fünf Schritte; vor dem Aktivieren werden App und Wirkung jedes Schritts gezeigt. Nachweise wie 069. Mira selbst schlägt solche Abläufe noch nicht vor.
- [x] **ALO-073 – Rückgängig-Funktion**: Unterstützte Aktionen sofort zurücknehmen.
  - Lokal getestet. Mira-Aktionen (war vorhanden) und die letzte Ausführung einer Automation; seither geänderte Einträge bleiben. `tests/alo-2027-routines.test.ts`.
- [x] **ALO-074 – Berechtigung je App**: Nur ausdrücklich freigegebene Funktionen und Daten.
  - Lokal getestet. War vorhanden: Aktionen nur nach Freigabe je App und Version, Widerruf wird vor jeder Ausführung erneut geprüft. `tests/marketplace-runtime.test.ts`.
- [x] **ALO-077 – Kontextübergabe zwischen Apps**: Inhalte einzeln vor Übergabe auswählen.
  - Lokal getestet. War vorhanden: einzelner Text wird als bearbeitbarer Entwurf übergeben, nichts wird gesendet. `tests/mira-handoff.test.ts`, `tests/browser/nexus.spec.ts`.
- [x] **ALO-080 – Mira-Aktionsverlauf**: Zeitpunkt und Ergebnis dokumentiert.
  - Lokal getestet. War vorhanden: Protokoll je Konto mit Zeitpunkt und Ergebnis, höchstens 200 Einträge auf dem Gerät. `tests/mira-activity-log.test.ts`.
- [x] **ALO-084 – Nachrichten bearbeiten**: Synchronisiert und gekennzeichnet.
  - Lokal getestet. War vorhanden: gekennzeichnet und live übertragen. `tests/nexus-edit-*.test.ts`, `tests/browser/nexus.spec.ts`. Offen: zwei echte Geräte.
- [ ] **ALO-085 – Nachrichten zurückziehen**: Lösch- und Aufbewahrungsregeln einhalten.
  - **Code fertig, wartet auf Datenbankfreigabe.** „Zurückziehen“ entfernt Text, Anhang und Reaktionen für alle; Gruppen-Moderatoren können es auch bei Mitgliedern. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [x] **ALO-088 – Bildergalerie je Chat**: Autorisierte Teilnehmer sehen gemeinsame Medien.
  - Lokal getestet. War vorhanden: Medien der geöffneten Unterhaltung. `tests/nexus-media-inventory.test.ts`. Offen: Prüfung mit einem fremden zweiten Konto.
- [ ] **ALO-089 – Dateiversand**: Server prüft erlaubte Typen und Größen.
  - **Code fertig, wartet auf Datenbankfreigabe.** PDF und TXT bis 5 MB, geprüft nach Inhalt und Endung, auch in der Speicherregel. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/alo-2027-social.test.ts`. Offen: echter Upload.
- [ ] **ALO-093 – Tippindikator**: Verschwindet zuverlässig nach Inaktivität.
  - **Code fertig, wartet auf Datenbankfreigabe.** Verschwindet nach höchstens 8 Sekunden ohne Eingabe; Abruf nur für Mitglieder des Chats, keine Live-Kanäle. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-094 – Lesebestätigungen**: Sichtbarkeit selbst einstellen.
  - **Code fertig, wartet auf Datenbankfreigabe.** Freiwillig und gegenseitig, einstellbar unter „Sichtbarkeit & Kontakte“. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-095 – Online-Status**: Freiwillig und widerrufbar.
  - **Code fertig, wartet auf Datenbankfreigabe.** Freiwillig, sofort widerrufbar, läuft nach 45 Sekunden ab. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-096 – Gruppenrollen**: Besitzer, Moderatoren, Mitglieder klar getrennte Rechte.
  - **Code fertig, wartet auf Datenbankfreigabe.** Private Gruppen mit Besitzer, Moderatoren und Mitgliedern; Rechte prüft die Datenbank. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [x] **ALO-099 – Warteschlange für Offline-Nachrichten**: Erneuter Versand ohne Duplikate.
  - Lokal getestet. War vorhanden: feste Kennung je Nachricht, kein doppelter Versand. `tests/nexus-outbox.test.ts`, `tests/browser/nexus.spec.ts`.
- [ ] **ALO-100 – Geräteübergreifende Synchronisierung**: Zwei Testgeräte konsistente Nachrichten und Zustände.
  - **Wartet auf Geräte.** Braucht zwei echte Geräte mit Testkonten.
- [ ] **ALO-109 – Aktivitätsfeed**: Nur freigegebene Aktivitäten chronologisch.
  - **Code fertig, wartet auf Datenbankfreigabe.** Feed aus einzeln geteilten Trainings, neueste zuerst. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-110 – Privatsphäre je Aktivität**: Sichtbarkeit vor/nach Teilen ändern.
  - **Code fertig, wartet auf Datenbankfreigabe.** Sichtbarkeit je Training: nur ich, Freunde, Club; jederzeit änderbar. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-113 – Private Clubs**: Kontrollierte Einladungen.
  - **Code fertig, wartet auf Datenbankfreigabe.** Private Clubs ohne Code, Einladung nur durch Besitzer an Freunde; Clubs fehlen dann in der Liga. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [ ] **ALO-118 – Blockierfunktion**: Gesperrte Kontakte keine neuen Direktkontakte.
  - **Code fertig, wartet auf Datenbankfreigabe.** Sperrt Freundschaft, Direktnachrichten, Gruppen, Listen und Einladungen in beide Richtungen. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-119 – Meldefunktion**: Problematische Inhalte gezielt melden.
  - **Code fertig, wartet auf Datenbankfreigabe.** Nachrichten und Club-Beiträge melden; Admins sehen sie unter „Gemeldete Inhalte“. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [ ] **ALO-120 – Sicherheitszentrum für soziale Kontakte**: Freigaben, Blockierungen und aktive Einladungen zentral.
  - **Code fertig, wartet auf Datenbankfreigabe.** „Sichtbarkeit & Kontakte“ im Sicherheitszentrum. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [x] **ALO-134 – Persönliche Rekordhistorie**: Frühere Bestwerte chronologisch erhalten.
  - Lokal getestet. „Frühere Bestwerte“ im Trainingsverlauf. `src/lib/workout-history.ts`, `tests/alo-2027-local-history.test.ts`, `tests/browser/own-data.spec.ts`. Reicht so weit zurück wie der geladene Verlauf.
- [ ] **ALO-136 – Laufstreckenübersicht**: Freigegebene GPS-Daten datenschutzgerecht darstellen.
  - **Eigener PR #916.** Hier nicht doppelt gebaut.
- [ ] **ALO-137 – Health-Connect-Synchronisierung**: Kontogebunden, keine Doppelzählung.
  - **Wartet auf Gerät.** Je Konto und Tag ein Eintrag, daher keine Doppelzählung (`tests/health-connect.test.ts`); nicht mit echtem Health Connect geprüft.
- [ ] **ALO-138 – Smartwatch-Anbindung**: Messungen eindeutig Ursprung zuordnen.
  - **Code fertig, wartet auf Datenbankfreigabe.** Die Datenbank vermerkt die Quelle je Einzelwert ab dem Einspielen; Anzeige unter „Herkunft der Werte“. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`. Offen: echte Uhr.
- [ ] **ALO-139 – Gemeinsames Gym-Training**: Partner nur vereinbarte Zusammenfassungen.
  - **Wartet auf zweites Konto.** Zusammenfassung nur nach Zustimmung (`tests/gym-partner.test.ts`); nicht mit zwei echten Konten geprüft.
- [ ] **ALO-147 – Kooperative Challenges**: Fortschritt je Teilnehmer nachvollziehbar.
  - **Code fertig, wartet auf Datenbankfreigabe.** Gemeinsames Ziel mit Beitrag je Person, gezählt aus gespeicherten Trainings. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [x] **ALO-149 – Saisonhistorie**: Tatsächliche Ergebnisse abgeschlossener Saisons abrufbar.
  - Lokal getestet. „Frühere Saisons“ zeigt gespeicherte Punkte und Liga abgeschlossener Saisons. `season.tsx`, `tests/browser/own-data.spec.ts`. Offen: echte abgeschlossene Saison.
- [ ] **ALO-150 – Verifizierte Saisonquelle**: Autorisierte Wertung höchstens einmal Punkte je Ereignis.
  - **Wartet auf Entscheidung.** Punkte je Ereignis sind vorbereitet (`20261228121000_verified_season.sql`), aber noch keine Stelle schreibt sie. Hendrik muss festlegen, welche geprüften Ergebnisse zählen.
- [ ] **ALO-151 – Micro-Challenge-Boni**: Server prüft Zielerreichung und einmalige Vergabe.
  - **Blockiert: unabhängige Nachweisquelle fehlt.** Der inaktive Entwurf zeigt persönlichen Fortschritt, erteilt aber keine neuen Bonus-XP aus selbst gemeldeten Trainings. Historische XP bleiben unverändert. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [ ] **ALO-153 – Synchronisierter Countdown**: Beide Geräte gleicher serverseitiger Startzeitpunkt.
  - **Teilweise.** Beide Geräte zählen vom Startzeitpunkt des Servers und gleichen ihre Uhr ab. `src/lib/battle-clock.ts`, `tests/alo-2027-routines.test.ts` mit falsch gehenden Uhren. Offen: zwei echte Geräte.
- [ ] **ALO-158 – XP-Verlauf**: Grund, Zeitpunkt und Betrag dokumentiert.
  - **Code fertig, wartet auf Datenbankfreigabe.** Betrag, Grund und Zeitpunkt ab dem Einspielen; früheres XP nur als Anfangsstand. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [x] **ALO-159 – Dart-Regel erhalten**: Admin-Bonus 20 XP je 24 Stunden entsprechend PR #902.
  - Regel unverändert, isoliert in PGlite geprüft: `tests/darts-xp-claim.test.ts`. Offen: ob die Migration produktiv angewendet ist.
- [ ] **ALO-160 – Schutz bestehender Leistungen**: Historische XP, Rekorde und Trainingswerte unverändert.
  - **Code fertig, wartet auf Datenbankfreigabe.** Das Paket verändert in der lokalen Datenbank keine XP, Rekorde oder Trainings. `docs/security/alo-2027/verify.sql` vergleicht vorher und nachher, nur lesend. Offen: Vergleich mit echten Daten.
- [x] **ALO-163 – Interaktive Testversionen**: Mini-Apps isoliert vor Installation ausprobieren.
  - Lokal getestet. „Vor der Installation ausprobieren“ für eigene Mini-Apps; der Server bestätigt vorher die Version, Aktionen und Speichern sind aus. `MarketplaceAppTrial.tsx`, `tests/marketplace-publishing.test.ts`.
- [ ] **ALO-165 – App-Bewertungen**: Je Konto und App eine änderbare Bewertung.
  - **Code fertig, wartet auf Datenbankfreigabe.** Eine änderbare Bewertung je Konto und App, nicht für eigene Apps. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [x] **ALO-167 – Berechtigungsübersicht**: Benötigte Daten und Rechte verständlich.
  - Lokal getestet. War vorhanden. `tests/marketplace-detail.test.ts`, `tests/browser/marketplace.spec.ts`.
- [x] **ALO-168 – Sichere App-Aktualisierung**: Neue Berechtigungen erneut zustimmen.
  - Lokal getestet. War vorhanden: jede neue Version verlangt neue Zustimmung. `tests/marketplace-authoring.test.ts`.
- [ ] **ALO-174 – Einkaufslisten mit Freunden**: Freigegebene Listen konfliktarm synchronisieren.
  - **Code fertig, wartet auf Datenbankfreigabe.** Geteilte Listen mit Freunden; Einträge werden einzeln gespeichert, dadurch keine überschriebenen Listen. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [x] **ALO-180 – Mini-App-Datenexport**: Persönliche Inhalte beim Entfernen exportierbar.
  - Lokal getestet. „Eingaben herunterladen“ im Löschdialog persönlicher Mini-Apps. `src/lib/marketplace-runtime.ts`, `tests/alo-2027-local-history.test.ts`.
- [ ] **ALO-182 – Spielstände über Geräte hinweg**: Freigegebene Spielstände konfliktgesichert synchronisieren.
  - **Code fertig, wartet auf Datenbankfreigabe.** Neonhain-Spielstand im Konto; bei zwei verschiedenen Ständen entscheidet die Person. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`.
- [x] **ALO-188 – Eigene Spiel-Challenges**: Persönliche Herausforderungen ohne freie XP-Vergabe.
  - Lokal getestet. „Eigene Challenges“ auf der Spieleseite, gezählt aus Alos Spielverlauf, ausdrücklich ohne XP, nur auf diesem Gerät. `src/lib/game-challenges.ts`, `tests/alo-2027-routines.test.ts`, `tests/browser/own-data.spec.ts`.
- [ ] **ALO-191 – Schnellere Startzeit**: Medianer Kaltstart 20 % schneller als gemessene Ausgangsversion.
  - **Nicht erreicht.** Median `/` bei 1,6 Mbit/s, 150 ms und 4x gedrosselter CPU, je 5 Kaltstarts: 5,04 s vorher, 5,06 s nachher. Google-Fonts-Stylesheet entfernt, weil es kein auswählbares Design nutzt; bei 3 s langsamem Google-Server 5,50 s vorher, 5,09 s nachher (je 3 Läufe).
- [x] **ALO-192 – Intelligentes Vorladen**: Häufig genutzte Bereiche schneller, keine privaten Inhalte vorladen.
  - Lokal getestet. Lädt im Leerlauf nur Programmdateien der drei meistgenutzten Bereiche, nie Daten; nicht bei Datensparmodus oder 2G/3G. `src/lib/frequent-pages.ts`, `tests/frequent-pages.test.ts`. Zeitgewinn nicht gemessen.
- [ ] **ALO-193 – Offline-Verfügbarkeit**: Persönliche Entwürfe und unterstützte Kernfunktionen offline.
  - **Teilweise.** Entwürfe, Aufgaben und ungesendete Trainings bleiben ohne Netz erhalten (`tests/browser/bad-connection.spec.ts`). Alo startet ohne Netz noch nicht.
- [ ] **ALO-194 – Universelle Wiederherstellung**: Unterbrochene Eingaben und Trainings nach Neustart fortsetzen.
  - **Teilweise.** Trainings, Mira-Entwürfe, ungesendete Nachrichten und neu auch Coach-Frage, Trainingsnotiz und Club-Beitrag werden nach Neustart fortgesetzt. `src/hooks/useSavedText.ts`. Zahlenfelder und kurze Formulare noch nicht.
- [ ] **ALO-195 – Zentrale Geräteverwaltung**: Aktive Sitzungen erkennen und einzeln widerrufen.
  - **Code fertig, wartet auf Datenbankfreigabe.** Liste angemeldeter Geräte mit einzelnem Abmelden; bis das Gerät es merkt, kann es bis zu einer Stunde dauern. `docs/security/alo-2027/`, `tests/alo-2027-database.test.ts`, `tests/browser/social.spec.ts`.
- [x] **ALO-196 – Vollständiger Datenschutzexport**: Eigene unterstützte Daten gesammelt herunterladen.
  - Lokal getestet. Export liest alle Seiten (vorher höchstens 1.000 Zeilen je Bereich) und 22 Bereiche; Fehler werden je Bereich genannt. `src/lib/account-data-export.ts`, `tests/account-data-export.test.ts`. Offen: Abruf mit echtem Konto.
- [ ] **ALO-197 – Lovable-Sicherheitsabgleich**: Alle verfügbaren Befunde mit Status, Nachweis, Verantwortlichem.
  - **Teilweise.** Eigener Abgleich mit 14 Befunden: `docs/security/LOVABLE-ABGLEICH-2026-12-28.md`. Die 14 Lovable-Einzelfunde liegen nicht im Repository; Export von Hendrik nötig.
- [ ] **ALO-198 – Automatisierte Mobile-Abnahme**: Kernabläufe auf Smartphone, Tablet, Desktop testen.
  - **Teilweise.** Hauptseiten und die Abläufe Nachricht, Training und Mira laufen automatisch auf Tablet-Größe (768, 820, 1.024 px), dazu Smartphone und Desktop. `tests/browser/tablet.spec.ts`. Offen: echte Geräte.

## Integration

- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.
