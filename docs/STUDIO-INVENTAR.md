# Alo Studio · Inventar

Die folgenden Routentabellen dokumentieren den Ausgangsstand 2cb55c2. Der aktuelle Stand der Unteransichten folgt im Nachtrag.

Lokaler Arbeitsbaum auf `design/alo-studio` mit #487 und #488. Statische Prüfung von Einstieg, gerenderten Komponenten und CSS-Importen. Browserprüfungen stehen separat im Abnahmeprotokoll. Die 37 eindeutigen UI-Pfade stammen aus `src/routeTree.gen.ts`. Die beiden Layouts zählen nicht zusätzlich. MCP und Well-known liefern keine App-Ansichten.

- **I – individuell gestaltet**. Eine eingebundene Studio-Regel oder eine eigene Studio-Komposition gestaltet den genannten Inhalt.
- **G – nur gemeinsamer Stil**. Basisvariablen, Standardschaltflächen, wiederverwendete Karten oder eine gemeinsame Hülle. Bestehende Classic- und Sport-Layouts können sich trotzdem unterscheiden.
- **O – offen**. Die Studio-Darstellung ist für diesen Inhalt nicht nachweisbar, etwa bei einer separaten Spielfläche. Auch eine vorhandene CSS-Datei allein belegt keine Gestaltung.

Die erste Kennung gilt für die Hauptansicht. Abweichende Unteransichten stehen separat in der letzten Spalte. Die Routendateien liegen unter `src/routes` bzw. `src/routes/_authenticated`, Komponenten unter `src/components`. Selektoren lassen sich in `src/studio*.css` nachschlagen.

## Einstieg, Navigation und Inhalte

| Pfad                      | Stand | Beleg und Grenzen                                                                                                                                                                                                                                                                                             |
| ------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                       | I     | `index.tsx` mit `data-studio-home`, Header, Launcher und Kategorie-Drawer. I für `HomeDashboard` mit Landschaft, Aktionen und Anpassungsleiste. G für Entfernen-Dialog, Mira-Diktat und Sprachdialog. O für eingebettete App-Inhalte im `MarketplacePublishedAppViewer`. Bei aktivem GTA-Start siehe `/gta6`. |
| `/auth`                   | I     | `studio-auth`, Dawn, `studio-providers`, Felder, Gastzugang und Umschalter für Anmeldung und Registrierung. G für Feldfehler.                                                                                                                                                                                 |
| `/.lovable/oauth/consent` | I | `data-studio-consent` mit deutscher Freigabekarte, isoliertem App-Namen, drei einzeln lesbaren Rechten in `studio-permissions` und beiden Entscheidungen. G für die reine Ladefehlermeldung. |
| `/areas`                  | I     | `studio-areas` gestaltet die gruppierten Verweise. G für Statusangaben unter der Navigation.                                                                                                                                                                                                                  |
| `/tools`                  | I     | Werkzeuge mit `data-tool`, Suche und Zurücksetzen über `ws-directory`, `ws-find` und `ws-reset`.                                                                                                                                                                                                              |
| `/alarm`                  | I     | `studio-alarm-scene` und `studio-time` für Weckzeit und Status. G für Ton und Formularfeedback.                                                                                                                                                                                                               |
| `/browser`                | I     | `AloBrowser` mit `studio-web`, Globus und Schnellzugriffen. Eigene Regeln für `ws-google`, `ws-results`, `ws-reader`, `ws-visual`, Bibliothek, Modi und Mira-Panel in `studio-workspace.css`. O für fremde Webseiten.                                                                                         |
| `/marketplace`            | I     | `MarketplaceAppCatalog` und `MarketplaceCustomApps` mit `store-row`, `store-detail`, `store-actions`, `store-manager`, Bibliothek, Filtern und Kontoabgleich. G für Gastzugang, Mira-Entwürfe und Footer-Info.                                                                                                |
| `/games`                  | I     | `studio-store.css` gestaltet `store-game-tools` und `store-arcade` in `games.tsx`. O für die eigentliche Spielfläche, Lade- und Fehlerbild im Vollbild.                                                                                                                                                       |
| `/gta6`                   | I     | `Gta6Hub` mit `hub-switch`, Küstenmotiv und kompakter Bereichsnavigation. `Coast.tsx` importiert `hub.css`. Einzelprüfung unten.                                                                                                                                                                              |
| `/sports`                 | I     | `s3-sports`, `s3-match` und `data-score` für Live- und Endstände. G für Teamfavoriten und Tabellen.                                                                                                                                                                                                           |
| `/football` | I | Wettbewerbswahl und Spielstände über `data-studio-football`, flexible Teamspalten und abwechselnde Tabellenzeilen. Die scrollbare Tabelle ist als benannter Bereich per Tastatur erreichbar. |
| `/match/$matchId` | I | `studio-scoreboard` mit separaten Teamspalten auf schmalen Geräten. `data-studio-match` gestaltet Spielkopf, Torschützen und Minutenangaben. |
| `/u/$slug`                | I     | `store-profile`, `store-record` und `sport-public-profile` in `studio-store.css`. G für einzelne Statistikwerte.                                                                                                                                                                                              |

## Kommunikation und Verwaltung

| Pfad                    | Stand | Beleg und Grenzen                                                                                                                                                                                                                                                         |
| ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/ai`                   | I     | `SuperAiPage` mit Begrüßung, Vorschlägen, Nachrichten, Eingabe, `studio-sessions` und `sport-ai-history`. I für Coach-Karte. G für Power-Panel, Anhänge, Diktat, Sprachdialog, Quellen, Aktivitäts- und Aktionskarten, App-Entwürfe und Manifest. I für `MiraLocal` mit den Modi `gta` und `actions`. `MiraActions` lädt `MiraActions.css` direkt. |
| `/coach` | I | Classic mit `data-coach-thread`, adaptivem Vorschlagsraster `studio-prompts`, rollenspezifischen Nachrichten und Eingabefokus. Sport verwendet `SuperAiPage`. |
| `/mira-devices`         | I     | `MiraDevicesPage` mit `manage-devices`, Suche, Auswahl und Geräteabschnitten in `studio-manage.css`.                                                                                                                                                                      |
| `/chat`                 | I     | `LocalChatShell` mit Suche, Filtern, Raumliste, leerer Auswahl, Thread, Blasen und Composer in `studio-chat.css`. I für `MiraNexusPanel` mit `studio-mira-nexus-form`. I für Anrufdialog und aktiven Anruf über `social-call`. G für Linkvorschau und Freundesfunktionen. |
| `/postfach`             | I     | `PostfachPage` mit Zielmarkierung, `data-unread`, Sonderregel für verpasste Anrufe und Aktionen. Einladungen und Popup über `social-invites` und `social-popup`.                                                                                                          |
| `/admin`                | I     | `alo-admin-page` mit eigener Kopfzeile, Seitenleiste, Formularen und `manage-count` für Rollenverwaltung. G für die einzelnen Meldungstexte im `FeatureReleaseDigestPanel`.                                                                                               |
| `/profile`              | I     | `profile-page-impl.tsx` mit `settings-category-group` und Containerregel für zweispaltige Kategorien. I für `data-profile-summary-card`, `preferences-search` und `preferences-sidebar`.                                                                                  |
| `/settings/$category` | I | `SettingsCategoryContent` kombiniert die gemeinsame Blockstruktur mit kategoriespezifischen Regeln unter `data-preferences`. Einzelprüfung unten. |
| `/settings/apps/$appId` | I     | `AppSettingsPage` mit `data-preferences` für Mira und Health. Mira mit Kontextauswahl, `manage-providers` und `manage-speech`. G für Health Connect, Smartwatch und ungültige Auswahl. Alarm hat eine eigene Route.                                                       |

### Einstellungen nach Kategorie

| Kategorie     | Stand | Beleg und Lücke                                                                                                                                                                                                                                                       |
| ------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| profile | I | Beschriftungen, Eingabeflächen für Profil und Kontosicherung sowie hervorgehobene Statusmeldungen unter `data-preferences="profile"`. G für Abmelden. |
| apps          | I     | `AppsSettingsList` mit `settings-app-row` und eigenen App-Symbolen.                                                                                                                                                                                                   |
| appearance    | I     | `ThemePicker` mit Vorschauen, Paletten und Favoriten, `DesignStylePicker`, `MenuAccentPicker` und `NavigationLayoutPicker` mit Homebar-Vorschau. `studio-start` für die Startwahl steht in `hub.css`. Direkter CSS-Import im StartPagePicker. 14 Farbwelten einschließlich Alo Glass. |
| training | I | `CoachPanel` mit flexiblem Kennzahlenraster, betonten Werten, Startvorschlägen und Ladehinweis unter `data-preferences="training"`. |
| community     | I     | `FriendsPanel`, `social-contact`, `social-pass` und `social-activity`. G für `BadgeGallery` und `PublicProfileSettings`.                                                                                                                                              |
| notifications | I | `NotificationSettings` mit markierten aktiven Erinnerungen und umbrechender Zeitauswahl unter `data-preferences="notifications"`. G für `RemoteControlPanel`. |
| controls      | I     | `data-feedback-switch` für Sound und Vibration.                                                                                                                                                                                                                       |
| privacy | I | `data-preferences="privacy"` mit hervorgehobener aktiver Freigabe am Switch und getrennten Aktionen für Geräte und Mira. |
| history       | I     | `preferences-history` für die Liste der letzten Trainings.                                                                                                                                                                                                            |
| security      | I     | `SecurityCenterPanel` mit spezifischen Überschriften unter `data-preferences="security"`.                                                                                                                                                                             |
| alo-lokal     | I     | `LocalDataPanel` mit eigener Gruppensteuerung unter `data-preferences="alo-lokal"`.                                                                                                                                                                                   |
| support       | I     | `preferences-tours` für Tutorials. G für `AloWebAppGuide`, `ErrorReportsPanel` und Version.                                                                                                                                                                           |

## Gesundheit, Training und Wettbewerb

| Pfad                     | Stand | Beleg und Grenzen                                                                                                                                                                                                        |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/health`                | I     | Heute mit `s3-vitals` und `data-vital` für Aktivität, Schlaf und Fitness. G für die jeweiligen Detailtabs und Quellen, gemeinsame Navigation und Widgets in `health.tsx`.                                                |
| `/training`              | I     | `TrainingDashboard` mit `training-hero`, Fortschritt und Planmetriken. I für die aufklappbare Analyse `s3-analysis` in `TrainingStudio`. I für `fit-mode`, `fit-week`, `fit-notes` und `fit-history`. G für Gym-Partner. |
| `/exercises`             | I     | `alo-exercises-page` mit eigener Suchleiste und `fit-results` für Treffer und Schaltflächen.                                                                                                                             |
| `/programs`              | I     | `alo-programs-page .grid-cols-7` gestaltet das Wochenraster. I für `fit-day` und `data-fit-day`. G für Programmauswahl, Start, Abschluss und Teilen.                                                                     |
| `/workout/$exerciseId`   | I     | `alo-training-focus`, `s3-count`, manueller Eintrag und Start. I für `fit-rpe` und `data-fit-stepper`. G für Moduswahl, Timer, Ergebnis und unbekannte Übung.                                                            |
| `/run`                   | I     | `run-metric` für Live-Messwerte. I für `fit-goal`. G für GPS-Status, Start, Pause, Stopp und Laufhistorie.                                                                                                               |
| `/calisthenics`          | I     | `data-path` mit aktivem Pfad in beiden Varianten. I für `fit-checkin` und `cali-skill-card`. G für Laststeuerung, Trend und Plateau.                                                                                     |
| `/cali-workout/$skillId` | I     | `s3-cali-session` und `s3-count` für Sitzung und Zähler. I für `fit-rest` und `fit-rpe`. G für Satzwerte, Abschluss und fehlenden Skill.                                                                                 |
| `/battle/`               | I     | `battle.index.tsx` gestaltet die Formatwahl über `data-format`. I für `social-invites`. G für Bot und Battle-Liste.                                                                                                      |
| `/battle/$id`            | I     | `s3-duel` und `s3-balance` für Live-Stand. G für Warten und Ergebnis.                                                                                                                                                    |
| `/battle-league`         | I     | `s3-podium` hebt Platz eins hervor. I für `#social-rivals` und `#social-rounds`.                                                                                                                                         |
| `/leaderboard`           | I     | `alo-leaderboard-page ol.grid` in Utilities für die ersten drei Plätze. I für `social-metrics` und `social-position`. G für die übrige Liste.                                                                            |
| `/season`                | I     | `alo-season-page ol.grid` für Podest. I für `social-season`, `social-budget` und `#social-rewards` mit Besitzstatus. G für Teilen.                                                                                       |
| `/clubs`                 | I     | `social-team`, `social-chip` und `social-percent` für Team und Fortschritt. G für Gründen, Beitritt, Mitglieder, Beiträge und Liga.                                                                                      |

### Eingebettete Ansichten

- **I** für das Widget-Raster mit Größen und Sonderregeln für `dayStats` und `weeklyVolume` in `studio-home.css`. **G** für die übrigen Widget-Inhalte im Raster. Die Zweige in `TrainingDashboard` umfassen Briefing, Schnellaktionen, Tagesform, Stimmung, Wasser, Notizen, kleine Challenge, Streak-Schutz, Erholung, Statistikring, Erinnerung, Miniblock, Kacheln, Liegestütze, Wochenplan und Rückblick, News, Spiele, Nexus, Battle-Statistik, Stundenplan, Vorschläge, Aufgaben, Woche, KI-Coach, Challenges, Freunde, Verlauf und Übungen.
- **G** für die Detailkarten in `health.tsx` zu Schrittziel, Gewicht, Schlafdefizit, Bereitschaft, Erholung, Wasser, Stimmung, persönlichen Extras, Gym-Kalender, Pausentimer, Toolbox, Health Connect und Smartwatch. Das gilt auch für Speicherfeedback und Verlaufshinweis.
- **I** für Navigation mit `homebar-items`, `alo-context-tabbar`, `alo-page-sidebar-link` und Bereichsmenü in `studio-navigation.css`. **G** für modulbezogene Befehle innerhalb dieser Hüllen.
- **I** für den Plus-Dialog und seine Befehlsliste über `alo-workspace.alo-dialog` und `alo-command-list`. **I** über `data-view`, `ws-date`, `ws-scope` und `ws-preview` für die Zweige Heute, Suche, Schnellerfassung, Sammlungen, Kurzbefehle und Datenschutz in `AloWorkspace`.
- **I** für Tour und Schritte in `TutorialOverlay` über `studio-tour`, Ladezustand in `router.tsx`, Fehler und fehlende Seite in `__root.tsx`, Wiederholen in `AloErrorBoundary` und Skeleton in `studio-feedback.css`. **G** für Dialoge, Bestätigungen, Popover, Offline-Banner, Toasts, Alarmmonitor und Mira-Zeiger in der globalen Hülle.

## GTA VI nach #488

Die Abschnittsliste steht in `components/gta/gta6-sections.ts`. Die Namen in der Tabelle bezeichnen die jeweiligen TSX-Dateien im selben Ordner.

| Ansicht           | Stand | Beleg und Lücke                                                                                                                                                                                                                                                                                             |
| ----------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home | I | Statistikraster mit hervorgehobenem Kontostand, tabellarischen Zahlen und schmaler Mobilansicht in `hub.css`. G für untergeordnete Standardfelder. |
| Import unter Home | I | `Gta6Import` importiert `gta6-import.css` für Eingabe, Vorschau und Speicherwarnung. Die Vorschau verwendet `--studio-wash`. |
| Garage | I | Eigene Kennzeichnung für Fahrzeugkarten, eigene SVG-Illustration im Leerzustand in `hub.css`. G für untergeordnete Standardfelder. |
| Missionen | I | Fortschrittsbereich mit getönter Fläche und markierten Checklistenpunkten in `hub.css`. G für untergeordnete Standardfelder. |
| Karte             | I     | `Gta6MapPanel` bindet `PlaceExplorer` mit eigener Ortssuche und `place-results` in `place-explorer.css` ein. G für manuelle Markierungseingabe und Liste.                                                                                                                                                   |
| Sammlungen | I | Fundraster mit unterschiedlichen Rahmen für gefundene und offene Einträge in `hub.css`. G für untergeordnete Standardfelder. |
| News | I | Schmalere Lesespalte mit eigener Titelschrift und Quellenlinks in `hub.css`. G für untergeordnete Standardfelder. |
| Assistent | I | `Gta6Hub` führt über `/ai#gta` zu `MiraLocal`. `SuperAiPage` rendert das lokale Panel in beiden Varianten. Ortsuche über `PlaceExplorer`, einmalige Spielstandfreigabe über `local-grant`, Antwort und Fehlerstatus in `MiraLocal.css`. Die frühere Datei `Gta6Assistant.tsx` ist entfernt. |

### Was der Fortschritt belegt

`lib/gta6-progress.ts` speichert den selbst gesetzten Wert von 0 bis 100 getrennt von den abgehakten Missionen. `lib/gta6-checklists.ts` blendet zwei Hinweise immer und zwei weitere ab einschließlich 50 bzw. 85 Prozent ein. `Gta6Home` und die lokale Antwort in `lib/gta6-assistant.ts` verwenden dieselbe Filterfunktion. `tests/gta6-hub.test.ts` prüft auch den Rückweg unter die Schwellen.

Die Links in `lib/gta6-catalog.ts` betreffen Spielangaben. Im geprüften Bestand fehlt ein Beleg für Spielgrenzen, exklusive Fahrzeugphasen, feste Eventzeiten, Entscheidungssperren oder unerreichbare Inhalte nach einem Finale. Die Schwellen sind Anzeigeentscheidungen von Alo. Die Startziele und Kapitel sind Beispiele. Externe Quellen wurden nicht live verifiziert.

## Bisherige Prüfungen zu 2cb55c2

`routes/__root.tsx` bindet `studio.css` ein. Beim letzten Abgleich waren alle 14 Studio-Teilblätter eingebunden, einschließlich Social, Fitness, Settings, Workspace, Store und Manage. `studio-details.css` wird separat in Fußball, Spielbericht, Coach, OAuth und `profile-page-impl.tsx` importiert. Hub, Import, Ortsansicht und lokale Mira-Panels laden ebenfalls eigenes CSS.

Offen bleibt die vollständige Abnahme aller Unteransichten in beiden Designvarianten, insbesondere bei hohem Kontrast, Touch-Tastaturen und reduzierter Bewegung. Die Medienabfragen in `studio.css` und `studio-utilities.css` begrenzen Einstieg, Globus und Zielpuls auf `prefers-reduced-motion: no-preference`. Das belegt keine vollständige Abdeckung aller Komponenten.

## Abnahme auf design/alo-studio

Getestet mit Chromium und simuliertem Supabase-Konto. Die Tests verwenden echte Komponenten und lokalen Browserspeicher. Authentifizierung, Synchronisation, Hardwaretastaturen und externe Anbieter wurden nicht im Produktivbetrieb getestet. Fehler externer Abrufe sind im isolierten Aufbau zu erwarten.

| Ablauf | Browserprüfung |
| --- | --- |
| Navigation | 320, 390 und 1366 px, hell und dunkel. Garage direkt öffnen, Home ohne Anker, zurück, vor, unbekannter Anker mit Reload, Startseite unter Darstellung umstellen, beide Ziele über / aufrufen. |
| Spiele | Bei gewähltem Spiel mit Enter öffnen und schließen, mehrere Spielziele, Fokus zurück auf den Auslöser. Kein Laden privater Spielinhalte für diese Prüfung. |
| Mira | Beide Einstiege, Vice City, lokale Einzelabfrage eines Testspielstands erst auf Knopfdruck, Dunkelmodus mit Rückgängig. Separate Prüfung von Hell und Dunkel nach Reload, Notiz als Aufgabe speichern und den neuen Eintrag trotz gleichem Titel fokussieren. |
| Nexus | Liste und Raum mobil nacheinander, am Desktop nebeneinander. Schnellantworten nur im Gespräch. Verkleinerte Fensterhöhe simuliert die Bildschirmtastatur. |
| Orte | Sechs Regionen und vier weitere Ziele aus der Rockstar-Seite zu Vice City. Keine abgeleiteten Koordinaten. Alle sechs Quellseiten am 19.12.2026 abrufbar. Direktlink, Reload, Verlauf, Tastatur, Tippfehler, Kategorie und Vergleich geprüft. |
| JSON | 320, 390 und 1440 px, beide Modi. Vorschau ohne Schreibzugriff, Abbrechen, Bestätigung, Backup, Wiederherstellung und blockierter Speicher. |
| Alo Glass | Isolierter Farbwähler bei 320, 390 und 1440 px. Auswahl, Favoriten, Fokus, Akzent und Hell/Dunkel-Vorschau. Auto per Systemfarbsimulation. Standard bleibt Eisblau. |

### GitHub-Statuskarten und öffentliche Issues

In Miras GitHub-Bereich liest der neue Statusabruf nach einem Klick ausschließlich öffentliche GitHub-Daten von Hendrik5000/nose-pushup. Der Server prüft vor dem Abruf die angemeldete ID gegen MIRA_GITHUB_ALLOWED_USER_ID. Die Karte verlinkt den tatsächlich abgefragten main-Commit. Das ist keine Aussage über den lokalen Arbeitsbranch oder den Deploymentstatus.

Der optionale Eingang wertet höchstens 30 aktuelle offene Issues mit Label alo-agent aus. Nur Bot-Konten mit numerischer GitHub-ID aus ALO_APPROVED_AGENT_IDS werden angezeigt. Das Label question kennzeichnet Rückfragen. Vorschauen benötigen eine eigene Zeile im Format `Preview: https://host/pfad` und einen exakt in ALO_PREVIEW_HOSTS freigegebenen Host. Beide Listen sind kommasepariert und standardmäßig leer. Keine Geheimnisse, personenbezogenen Daten oder privaten Inhalte in öffentliche Issues schreiben.

Mira zählt die geprüften Einträge lokal. Titel bleiben als fremde Inhalte gekennzeichnet. Die Ansicht überträgt keine Alo-Daten und führt keine Befehle aus. Antworten erfolgen erst nach Hendriks eigener Prüfung auf GitHub. Kein Livezugang zu Codex nachgewiesen. Autorisierung und Filter wurden mit simulierten Antworten getestet. Ein Live-Abgleich mit freigegebenen Agenten steht aus.

## Nachtrag zum Stand c0adb49

Diese Tabelle ersetzt die früheren G- und O-Einträge für die aufgeführten Unteransichten. I bezeichnet eine individuelle Gestaltung, G den gemeinsamen Stil und O noch offene Inhalte. Eine eigene Gestaltung belegt keine vollständige Browserabnahme. Die zusätzlichen Regeln stehen in `src/studio-subviews.css`, `src/studio-navigation.css` und `src/components/mira/studio-inbox.css`.

| Unteransicht | Stand | Umsetzung und technische Grenzen |
| --- | --- | --- |
| App-Bibliothek, Entfernen und App-Aktionen | I | Positionskorrektur, Fokus zurück zum Auslöser, eigene Abstände, Titel und Aktionsflächen |
| Anmeldung, OAuth-Ladefehler | I | Markierte Feldfehler und eigene Wiederholungsansicht ohne rohe Fehlermeldung |
| Wecker, Tonprobe, Speicherfeedback | I | Aktivzustand mit reduzierbarer Animation und lesbarer Speicherstatus |
| Store, Gastansicht, Entwürfe und Footer | I | Einladung zur Anmeldung, Vorschau und Verwaltung mit eigenem Hintergrund |
| Spielzugang und Ladefehler | I | Ladeindikator und Fehleransicht für die Vollbildhülle |
| Sportfavoriten, Tabelle und Profilwerte | I | Markierung und größere Trefferflächen, Tabellenabstände und Zahlenstil |
| Mira, Anhang, Diktat, Sprachdialog, Quellen und Werkbank | I | Begrenzte Menühöhe, Diktatmarkierung, separate Sprachfläche, hervorgehobene Quellen |
| Mira, Auftragsnachrichten | I | Freigabe in zwei Schritten, Empfänger und Projekt sichtbar. Getrennt von GitHub-Issues |
| Nexus-Linkvorschau und Adminmeldungen | I | Rahmen und Umbruch für Links, eigene Hinweisflächen für Status und Fehler |
| App-Einstellungen, Health Connect und Smartwatch | I | Eigene Ansicht bei fehlender App, farblich getrennte Geräteabschnitte |
| Abmelden, Abzeichen, Freigaben, Fernsteuerung, Anleitung, Fehlerberichte | I | Kontofarbe, flexibles Raster, aktive Freigaben, Kopplung, offene Hilfeabschnitte und Protokollzeilen |
| Gesundheitsnavigation, Trainingspartner, Programmauswahl und Teilen | I | Gruppierung, Kontaktfläche, sichtbare Auswahl und Rückmeldung zum Teilen |
| Übung oder Skill fehlt | I | Eigene Pfadillustration und direkte Rückkehr zur Liste. Fehlende Übung bleibt vom Ladefehler getrennt |
| Laufen, Verlauf und Steuerung | I | Aktionsgrößen und Zeilenmarkierung, Statusfläche |
| Plateau, Bot-Auswahl, Wettkampfliste, Warten und Ergebnis | I | Plateaukontrast, eigene Flächen für laufende und abgeschlossene Begegnungen |
| Rangliste, Saison, Club | I | Eigene Platzierung, Teilen, Gründung, Code-Eingabe, Mitglieder, Beiträge und Liga |
| Hub-Markierungen | I | Eingabegruppe mit eigener Fläche und angepassten Feldgrößen |
| Bereichstexte, Versionszeile und Aktivitätsverlauf | I | Lesespalten, Versionsmarke, umbrechende Zeitachse mit Datumswerten |
| Gesundheitsquellen und Detailtabs | I | Getrennte Akzente für Aktivität, Schlaf und Fitness, eigene Quellenkarten |
| Training, Modus, Zeit und Ergebnis | I | Abgesetzte Moduswahl und Zeitwerte, eigener Speicherknopf |
| Belastungssteuerung, GPS und Satzwerte | I | Umschaltende Kopfzeile, GPS-Fehler als Alarm, abgeschlossene Sätze mit klaren Zählwerten |
| Mira-Aktivität, Freundesauswahl und Nexus-Aktionen | I | Ereigniszeilen, geöffnete Auswahl und Aktionen mit Tastatur- und Touchzielen |
| Eingabefelder im Hub, Berechtigungsdialoge, weitere Kontextmenüs | G | Gemeinsame Bedienelemente ohne separate Spezialansicht für jedes Feld |
| Trainingsauswertung, Trendverlauf, Detailtabellen und Gerätewerte | G | Individuelle übergeordnete Ansichten, gemeinsame Werte- und Datenkomponenten |
| Fremde Webseiten, eingebettete App-Inhalte und interne Spieloberflächen | O | Inhalt und Funktion der eingebetteten Anwendungen blieben unverändert |

### Simulationen und sichtbare Ergebnisse

Chromium mit simuliertem Konto, 320, 390 und 1366 Pixel Breite, 850 Pixel Höhe, Hell und Dunkel, Alo Glass, reduzierte Bewegung. Externe Dienste waren blockiert. Die Prüfung umfasst keine Produktion und keine physischen Geräte.

- Startziel Dashboard und zurück zum GTA-Hub nach erneutem Aufruf von /, Garage per Direktlink, leere und unbekannte Anker, Vor- und Zurücknavigation.
- Nexus mit Raumauswahl, Rückweg mobil, Schnellantworten per Enter und separater Aktionszeile bei schmalen Breiten. Mira mit Anhangmenü und Werkzeugauswahl. Bei reduzierter Fensterhöhe von 390 px blieb die Eingabe in beiden Apps über der unteren Navigation. Das simuliert Platzmangel, keine Betriebssystemtastatur.
- App-Bibliothek per Tastatur, Tab im Dialog, Escape und Fokus zurück zum Auslöser. Vorher öffnete sich die Bibliothek bei 320 Pixeln mit x = −144 und y = −425. Nachher lagen alle sechs Varianten bei x = 0 und y = 0 mit 288, 351 oder 384 Pixel Breite.
- Wecker, fehlende App-Einstellungen, fehlender Skill und manuelle Kartenmarkierung ohne horizontalen Seitenüberlauf. Tastaturfokus auf den geprüften Bedienelementen. Kein echter Weckalarm im Hintergrund getestet.
- [Auftragskanal](STUDIO-POSTFACH.md). HTTP-Testagent und echte isolierte Mira-Komponente, lokale SQLite-Datenbank, simulierte Eigentümersitzung. Vor Freigabe keine Antwort, nach Freigabe genau der geprüfte Text. Auch doppelte Meldungen, falsche Konten, falsche Aufträge, Änderung bereits freigegebener Antworten, Ratenlimit und Entzug getestet. D1 separat simuliert. Keine Live-Codex-Verbindung.

### Verbleibende Abnahme

Kein Mobilgerät war angeschlossen. Auf iOS Safari und Android Chrome sind Softkeyboard mit Mira und Nexus, Wechsel zwischen Hoch- und Querformat, sichere Bildschirmränder, Zurück-Geste, Touch-Fokus, Sprachberechtigung, Ton und Alarm im Hintergrund zu prüfen. Am Desktop fehlen die systematische Prüfung mit Screenreader und hohem Kontrast sowie die vollständige Abnahme der beiden Layoutvarianten und der G- und O-Einträge. Die Agentenschnittstelle braucht für einen Livebetrieb einen freigegebenen Dienst, eine verifizierte Eigentümersitzung und einen tatsächlich provisionierten Speicher. Der lokale Test sagt nichts über eine bestehende Live-Integration aus.
