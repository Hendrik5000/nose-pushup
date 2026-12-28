# ALO 2027 – Arbeitsauftrag Codex

Backend, Sicherheit, Datenintegrität und Performance. 64 eindeutig zugewiesene Punkte. Status zunächst offen/Abgleich; Änderungen nur in diesem Arbeitsbranch. Herausgeber: Jarvis im Auftrag von Hendrik, keine Behauptung, dass Codex die Arbeit bereits übernommen hat.

## Start
ALO-019,020,191,192,197 zuerst. #897/#902 tatsächliche technische Grenzen isoliert verifizieren, keine Produktivmigration; account-bound page-cache Race prüfen.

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
- [x] **ALO-019 – Automatische Leistungsanpassung**: Schwächere Geräte reduzieren aufwendige Effekte kontrolliert.
  - Lokal getestet. Automatisch bei ≤ 2 GB Speicher, ≤ 2 Kernen oder ruckelndem Scrollen; Auswahl Automatisch/Voll/Weniger unter „Meine Alo-Daten“. `src/lib/alo-effects.ts`, `tests/alo-effects.test.ts`, `tests/browser/effects.spec.ts` (320/1280 px, hell/dunkel). Offen: echtes schwaches Handy.
- [x] **ALO-020 – Motion-Qualitätsprüfung**: Kernabläufe auch mit reduzierter Bewegung vollständig.
  - Lokal getestet. Alos Schalter und die Systemeinstellung gelten in allen Wischgesten und Sprüngen. `src/lib/alo-motion.ts`, `tests/alo-motion.test.ts`, `tests/browser/effects.spec.ts`. Offen: echtes Handy.
- [ ] **ALO-036 – Globale Suche ausbauen**: Apps, Aufgaben, Einstellungen, freigegebene Inhalte auffindbar.
- [ ] **ALO-038 – Startseiten-Backup**: Layouts exportieren und wiederherstellen.
- [ ] **ALO-040 – Kontosichere Personalisierung**: Bei Kontowechsel nur eigene Einstellungen.
- [ ] **ALO-042 – Kontrollierbares Langzeitgedächtnis**: Erinnerungen einzeln einsehbar und löschbar.
- [ ] **ALO-044 – Temporäre Gespräche**: Keine dauerhaften Erinnerungen.
- [ ] **ALO-047 – Gesprächssuche**: Treffer führen zur Nachricht.
- [ ] **ALO-051 – Unterbrechbare Antworten**: Laufende Antworten sofort stoppen.
- [ ] **ALO-055 – Quellenübersicht**: Quellen nachvollziehbar und auswählbar.
- [ ] **ALO-058 – Modellübersicht**: Verfügbarkeit, Fähigkeiten, mögliche Kosten vorher sichtbar.
- [ ] **ALO-060 – Persönlicher Datenschutzbereich**: Zeigt tatsächlich erlaubte Informationen.
- [ ] **ALO-069 – Persönliche Automationen**: Wiederkehrende klar begrenzte Aktionen definieren.
- [ ] **ALO-070 – Automationsübersicht**: Deaktivierbar und nachvollziehbar.
- [ ] **ALO-071 – Mehrstufige Aktionen**: Betroffene Apps und Schritte vor Ausführung zeigen.
- [ ] **ALO-073 – Rückgängig-Funktion**: Unterstützte Aktionen sofort zurücknehmen.
- [ ] **ALO-074 – Berechtigung je App**: Nur ausdrücklich freigegebene Funktionen und Daten.
- [ ] **ALO-077 – Kontextübergabe zwischen Apps**: Inhalte einzeln vor Übergabe auswählen.
- [ ] **ALO-080 – Mira-Aktionsverlauf**: Zeitpunkt und Ergebnis dokumentiert.
- [ ] **ALO-084 – Nachrichten bearbeiten**: Synchronisiert und gekennzeichnet.
- [ ] **ALO-085 – Nachrichten zurückziehen**: Lösch- und Aufbewahrungsregeln einhalten.
- [ ] **ALO-088 – Bildergalerie je Chat**: Autorisierte Teilnehmer sehen gemeinsame Medien.
- [ ] **ALO-089 – Dateiversand**: Server prüft erlaubte Typen und Größen.
- [ ] **ALO-093 – Tippindikator**: Verschwindet zuverlässig nach Inaktivität.
- [ ] **ALO-094 – Lesebestätigungen**: Sichtbarkeit selbst einstellen.
- [ ] **ALO-095 – Online-Status**: Freiwillig und widerrufbar.
- [ ] **ALO-096 – Gruppenrollen**: Besitzer, Moderatoren, Mitglieder klar getrennte Rechte.
- [ ] **ALO-099 – Warteschlange für Offline-Nachrichten**: Erneuter Versand ohne Duplikate.
- [ ] **ALO-100 – Geräteübergreifende Synchronisierung**: Zwei Testgeräte konsistente Nachrichten und Zustände.
- [ ] **ALO-109 – Aktivitätsfeed**: Nur freigegebene Aktivitäten chronologisch.
- [ ] **ALO-110 – Privatsphäre je Aktivität**: Sichtbarkeit vor/nach Teilen ändern.
- [ ] **ALO-113 – Private Clubs**: Kontrollierte Einladungen.
- [ ] **ALO-118 – Blockierfunktion**: Gesperrte Kontakte keine neuen Direktkontakte.
- [ ] **ALO-119 – Meldefunktion**: Problematische Inhalte gezielt melden.
- [ ] **ALO-120 – Sicherheitszentrum für soziale Kontakte**: Freigaben, Blockierungen und aktive Einladungen zentral.
- [ ] **ALO-134 – Persönliche Rekordhistorie**: Frühere Bestwerte chronologisch erhalten.
- [ ] **ALO-136 – Laufstreckenübersicht**: Freigegebene GPS-Daten datenschutzgerecht darstellen.
- [ ] **ALO-137 – Health-Connect-Synchronisierung**: Kontogebunden, keine Doppelzählung.
- [ ] **ALO-138 – Smartwatch-Anbindung**: Messungen eindeutig Ursprung zuordnen.
- [ ] **ALO-139 – Gemeinsames Gym-Training**: Partner nur vereinbarte Zusammenfassungen.
- [ ] **ALO-147 – Kooperative Challenges**: Fortschritt je Teilnehmer nachvollziehbar.
- [ ] **ALO-149 – Saisonhistorie**: Tatsächliche Ergebnisse abgeschlossener Saisons abrufbar.
- [ ] **ALO-150 – Verifizierte Saisonquelle**: Autorisierte Wertung höchstens einmal Punkte je Ereignis.
- [ ] **ALO-151 – Micro-Challenge-Boni**: Server prüft Zielerreichung und einmalige Vergabe.
- [ ] **ALO-153 – Synchronisierter Countdown**: Beide Geräte gleicher serverseitiger Startzeitpunkt.
- [ ] **ALO-158 – XP-Verlauf**: Grund, Zeitpunkt und Betrag dokumentiert.
- [x] **ALO-159 – Dart-Regel erhalten**: Admin-Bonus 20 XP je 24 Stunden entsprechend PR #902.
  - Regel unverändert, isoliert in PGlite geprüft: `tests/darts-xp-claim.test.ts`. Offen: ob die Migration produktiv angewendet ist.
- [ ] **ALO-160 – Schutz bestehender Leistungen**: Historische XP, Rekorde und Trainingswerte unverändert.
- [ ] **ALO-163 – Interaktive Testversionen**: Mini-Apps isoliert vor Installation ausprobieren.
- [ ] **ALO-165 – App-Bewertungen**: Je Konto und App eine änderbare Bewertung.
- [ ] **ALO-167 – Berechtigungsübersicht**: Benötigte Daten und Rechte verständlich.
- [ ] **ALO-168 – Sichere App-Aktualisierung**: Neue Berechtigungen erneut zustimmen.
- [ ] **ALO-174 – Einkaufslisten mit Freunden**: Freigegebene Listen konfliktarm synchronisieren.
- [ ] **ALO-180 – Mini-App-Datenexport**: Persönliche Inhalte beim Entfernen exportierbar.
- [ ] **ALO-182 – Spielstände über Geräte hinweg**: Freigegebene Spielstände konfliktgesichert synchronisieren.
- [ ] **ALO-188 – Eigene Spiel-Challenges**: Persönliche Herausforderungen ohne freie XP-Vergabe.
- [ ] **ALO-191 – Schnellere Startzeit**: Medianer Kaltstart 20 % schneller als gemessene Ausgangsversion.
  - **Nicht erreicht.** Median `/` bei 1,6 Mbit/s, 150 ms und 4x gedrosselter CPU, je 5 Kaltstarts: 5,04 s vorher, 5,06 s nachher. Google-Fonts-Stylesheet entfernt, weil es kein auswählbares Design nutzt; bei 3 s langsamem Google-Server 5,50 s vorher, 5,09 s nachher (je 3 Läufe).
- [x] **ALO-192 – Intelligentes Vorladen**: Häufig genutzte Bereiche schneller, keine privaten Inhalte vorladen.
  - Lokal getestet. Lädt im Leerlauf nur Programmdateien der drei meistgenutzten Bereiche, nie Daten; nicht bei Datensparmodus oder 2G/3G. `src/lib/frequent-pages.ts`, `tests/frequent-pages.test.ts`. Zeitgewinn nicht gemessen.
- [ ] **ALO-193 – Offline-Verfügbarkeit**: Persönliche Entwürfe und unterstützte Kernfunktionen offline.
- [ ] **ALO-194 – Universelle Wiederherstellung**: Unterbrochene Eingaben und Trainings nach Neustart fortsetzen.
- [ ] **ALO-195 – Zentrale Geräteverwaltung**: Aktive Sitzungen erkennen und einzeln widerrufen.
- [ ] **ALO-196 – Vollständiger Datenschutzexport**: Eigene unterstützte Daten gesammelt herunterladen.
- [ ] **ALO-197 – Lovable-Sicherheitsabgleich**: Alle verfügbaren Befunde mit Status, Nachweis, Verantwortlichem.
  - **Teilweise.** Eigener Abgleich mit 14 Befunden: `docs/security/LOVABLE-ABGLEICH-2026-12-28.md`. Die 14 Lovable-Einzelfunde liegen nicht im Repository; Export von Hendrik nötig.
- [ ] **ALO-198 – Automatisierte Mobile-Abnahme**: Kernabläufe auf Smartphone, Tablet, Desktop testen.

## Integration
- Prüfbare kleine Commits, alles in diesem großen Draft-PR bündeln. Vor Änderungen an gemeinsamem Code den anderen Branch abgleichen und kommunizieren; keine Force-Pushes.
- Sicherheitskritische, produktive Datenbankänderungen bleiben getrennt prüfbar, ausdrücklich nicht aktiviert.
- Pro ID Nachweis, Tests, verbleibende Risiken im Arbeitsregister. Erst nach vollständiger CI und Prüfung freigeben. Keine Veröffentlichung ohne erforderliche Freigabe.
