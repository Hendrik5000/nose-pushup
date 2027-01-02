# Alo Android · Expo SDK 54

Lokaler Entwicklungsstand, nur für interne Tests. Dieses Verzeichnis ist eine eigenständige Expo-App im bestehenden Repository. Die React-Webanwendung wird weder eingebunden noch verändert. Der Build verbindet sich mit dem bestehenden Alo-Supabase-Projekt und mit https://alo-web.lovable.app/native/mira. Der öffentliche Supabase-Clientschlüssel steht in client.js. Aktionen wie Registrierung und Nachrichtenversand wirken auf echte Daten. Zum Testen eigene Testkonten verwenden.

## Build

Mit Node 22 oder 24 und JDK 21 im Verzeichnis expo ausführen.

```sh
npm ci
npx expo export --platform android
npx expo prebuild --platform android --no-install
cd android
./gradlew -PreactNativeArchitectures=arm64-v8a assembleRelease bundleRelease
```

Android SDK 36, Build Tools 36, CMake 3.22.1 und das vom Expo-Template angeforderte NDK installieren. In der lokalen Buildumgebung wurden im erzeugten android/build.gradle nach expo-root-project die Einstellungen ext.ndkVersion = "27.2.12479018" und ext.buildToolsVersion = "35.0.0" gesetzt. Generierte Android-Dateien sind nicht im Quellpaket enthalten. Das Expo-Template verwendet bei diesem lokalen Build für beide Pakete den Debug-Schlüssel. Für Play vor dem Build eine eigene Release-Konfiguration mit dem bestehenden Upload-Schlüssel und einem freien höheren Versionscode einrichten. Private Schlüssel nicht ins Repository legen.

## Prüfumfang

PARITY.md ist eine statische Bestandsaufnahme des lokalen Web-Quellstands. Ein Eintrag bedeutet keine Abnahme. Dynamisch geladene Inhalte, der neuere Lovable-Stand, Berechtigungen und tatsächliche Ansichten auf Geräten sind zusätzlich zu prüfen.

- Anmeldung mit E-Mail, Registrierung, Google im Systembrowser und Rückkehr über app.lovable.nosypushup://auth/callback. Abmeldung und Kontowechsel mit zwei Testkonten prüfen.
- Mira mit Original-SVG-Pfaden, Begrüßung, verschlüsseltem lokalem Textverlauf, Diktat und Vorlesen. Sprachgespräch siehe 1.0.9. Der manuelle Cloud-Abruf liest bereits synchronisierte Textnachrichten. Das Fortsetzen speichert beim Antworten eine lokale Kopie. Kein Cloud-Schreiben, keine Binäranhänge oder Modellverwaltung. Temporäre Chats werden nicht im lokalen Verlauf abgelegt. Auch temporäre Anfragen werden zum Antworten an Mira übermittelt.
- Nexus-Direktnachrichten, letzte 60 Nachrichten und Echtzeit-Aktualisierung. Gruppen und Bildanzeige wurden mit Version 1.0.4 ergänzt. Anrufe und Medienversand fehlen.
- Health und Training lesen bestehende Werte. Tageswerte und lokaler Satzpausentimer. Keine Sensoraufnahme oder Health-Connect-Synchronisierung.
- Spielekatalog mit lokalem Schach. Die weiteren Spiele sind nicht spielbar. Marketplace zeigt den Katalog ohne Installation oder Veröffentlichung.
- Profilwerte und lokale Abmeldung. Weitere Einstellungen und viele Seiten fehlen. Tastatur, Zurück-Gesten, Hellmodus, Schriftgrößen, Originalanimationen und Screenshot-Abgleich sind offen.


## Änderungen in 1.0.2

- Mira-Seitenleiste, Suche, temporäre Chats und 14 Aufgaben aus src/lib/super-ai-tools.ts. Die Speicherung ist pro Konto getrennt. Das Löschen in der App betrifft ausschließlich lokale Gespräche.
- Dashboard, Programme, Übungen, Rangliste und Club-Liga lesen vorhandene Daten. Der Ausbau von Training und Programmen folgt in 1.0.3.
- Einstellungen verwenden die Levelberechnung und Suchlogik der Website. Auswahl für Mondlandschaft und Vorlesen wird lokal gespeichert. Die Kategorien sind unvollständig.
- Die Anzeige von Kontakten verwendet Initialen, falls kein öffentliches Bild im angebundenen Supabase-Speicher verfügbar ist.

Die Prüfungen mit node history-check.cjs und node layout-check.cjs verwenden simulierte Speicherung bzw. berechnete Maße. Sie erfordern keine Anmeldedaten. Für die optische Abnahme dieselbe Android-Anzeige, Schriftgröße, App-Sprache, Farbauswahl und dasselbe Konto verwenden. Zuerst eine leere Mira-Ansicht nach Ablauf der Animation vergleichen, danach Sidebar, Verlauf, Tastatur, Bibliothek und Einstellungen.

## Änderungen in 1.0.3

Unter Training → Übungen wähle die Weiter-mit-Karte oder eine Übungskarte. Die manuelle Erfassung nutzt die Satzlogik der Website. Gehaltene Positionen werden in Sekunden eingetragen. Zurück pausiert die Einheit. Die nächste Auswahl derselben Übung öffnet den verschlüsselten Entwurf. Die Schaltfläche Training speichern schreibt ins bestehende Konto. Bei unklarer Serverantwort bleibt die ursprüngliche ID für den nächsten Versuch erhalten. Die App vergibt keine XP selbst.

Programme lesen den aktuellen Plan und bieten Tagesabschluss, Überspringen und Teilen an. Abgeschlossene Programme werden nicht automatisch neu gestartet. Häkchen einzelner Programmsätze sind nur während der Ansicht gespeichert. Tagesabschlüsse landen in user_program_days und user_programs, manuelle Einheiten separat in workouts. Kameraerkennung, automatische Offline-Synchronisierung und Neustart abgeschlossener Programme fehlen.

Unter Apps → Dock bearbeiten lassen sich bis zu vier Apps auswählen und nach oben verschieben. Die Bibliothek bleibt zugänglich. Die Anordnung gilt für dieses Gerät und Konto. Die vier Einträge im Spielekatalog entsprechen dem gewünschten Umfang. Nur Schach ist bisher lokal spielbar.

Zusätzliche lokale Tests mit Node 24

```sh
node --experimental-strip-types training-check.mjs
node save-check.cjs
```

Der zweite Test simuliert Serverantworten und schreibt keine Nutzerdaten. Vor einer Veröffentlichung auf einem Android-Gerät mit Testkonto Abbruch, erneutes Öffnen, Kontowechsel, Netzunterbrechung sowie Anzeige in der Website prüfen.

## Änderungen in 1.0.4

Nexus nutzt die bestehenden Supabase-Räume, Direktchats und privaten Gruppen. Die Freundesauswahl verwendet bestätigte Kontakte. Neue Gruppen werden erst nach Bestätigung angelegt. Eine neue Direktunterhaltung kann bereits durch die Auswahl eines Freundes entstehen. Die jeweils letzten 200 Nachrichten werden mit Zeit, Antworten, Absendern und Reaktionen geladen. Eingehende Bilder werden nach Antippen über eine kurzzeitig gültige URL abgerufen. Fremde URLs und Pfade aus anderen Unterhaltungen werden nicht geöffnet.

Die App nutzt die vorhandenen Zugriffsregeln des Servers. Die lokalen Tests mit node --experimental-strip-types nexus-check.mjs simulieren diese Schnittstellen. Die Prüfung mit zwei echten Konten steht aus. Änderungen an Reaktionen können eine manuelle Aktualisierung erfordern. Ältere Nachrichten, Uploads, Anrufe, umfassende Gruppenverwaltung und eine vollständige visuelle Abnahme sind offen.

## Änderungen in 1.0.5

Die native Anmeldung verwendet die Pfade aus Dawn.tsx und die dunklen Farben aus studio.css. Der Probebereich aus TryAlo.tsx zählt lokal, wertet drei Beispielmahlzeiten oder eine eigene Eingabe mit foods.ts aus und bietet fünf Begleiter an. Die Demo speichert keine Eingaben. Die Google-Anmeldung verwendet weiterhin den bisherigen PKCE-Ablauf. Der Film, der Gastzugang und weitere Anbieter sind hier nicht enthalten.

Für Mira stammen die Pfade aus AloHorizon.tsx, MiraMascot.tsx und SoftPets.tsx. Das Expo-Plugin withFog.cjs registriert die native Android-Ansicht und begrenzt die lokale Variante auf ARM64. Ab Android 13 verwendet die App eine Übertragung des Nacht-Shaders aus AloFog.tsx in AGSL, darunter die vorbereiteten Nebelbilder. Bewegungen und Farbverlauf sind ohne Gerät nicht visuell bestätigt. Der Probebereich enthält eine statische Sonnenaufgangsgrafik mit Nebel. Die Begleiterauswahl unter Mira-Einstellungen gilt lokal je Konto. Freischaltstufen und Synchronisierung dieser Auswahl fehlen.

Der Chat verwendet den Markdown-Parser und den Zeitplan aus dem Webprojekt. native/mira liefert weiterhin eine vollständige Antwort. Die Anzeige erfolgt anschließend abschnittsweise. Stoppen bricht die lokale HTTP-Anfrage ab. Der Server kann eine bereits gestartete Berechnung fortsetzen.

Lokale Prüfungen ohne Anmeldung oder Android-Gerät

```sh
node render-check.cjs
node --experimental-strip-types answer-check.mjs
node layout-check.cjs
node history-check.cjs
node save-check.cjs
node --experimental-strip-types nexus-check.mjs
node --experimental-strip-types training-check.mjs
```

Der Geometrietest nimmt 591 × 1280 Pixel, Faktor 1,5, 48 Pixel oberen und keinen unteren Systemabstand an. Er vergleicht Rechenwerte mit der Referenz. Die Abnahme aller Ansichten in PARITY.md bleibt offen. Der lokale Webquellstand kann von der veröffentlichten Website abweichen.

## Änderungen in 1.0.6

Library.js übernimmt die Gliederung und Maße aus AloMobileShell.tsx, app-icon.css und app-library.css für die bereits nativ verfügbaren Apps. Die Suche bleibt beim Scrollen erreichbar. Sie verwendet die Suchregeln aus alo-library-search.ts. Im Bearbeitungsmodus lassen sich Dock-Plätze durch Ziehen innerhalb des Docks oder mit den Pfeiltasten verschieben. Ein voller Platz kann gezielt ersetzt werden. Die App übernimmt bestehende Pin-Listen und speichert Ordner, Profile, die zuletzt geöffneten Apps und den Tagesmodus pro Konto auf dem Gerät. Die Suche lebt nur während der Sitzung. Die Tagesansicht verlinkt auf verfügbare native Ziele. Geräteübergreifende Dock-Synchronisierung und die vollständige Tageszusammenfassung fehlen.

Inbox.js nutzt die bestehende Tabelle postfach_items mit Kontofilter, die Freundschafts-RPCs und beim Öffnen eines Freundeschats den Nexus-Client. Die Ansicht enthält die letzten 100 Meldungen mit Suche, Datumsgruppen, Lesestatus und Filtern. Änderungen werden bei geöffnetem Postfach über Supabase Realtime und periodisches Aktualisieren abgerufen. Antworten auf Freundschaftsanfragen, Einladungen und Löschen wirken auf das echte Konto. Battle-Einladungen und verpasste Anrufe werden angezeigt. Eine Battle-Antwort, ein Rückruf oder lokale Aufgabenerinnerungen sind noch nicht verfügbar.

Zusätzliche lokale Tests

```sh
node --experimental-strip-types library-check.mjs
node --experimental-strip-types inbox-check.mjs
node render-check.cjs
```

Der Komponententest simuliert React, native Elemente, Bildschirmbreiten und SecureStore. Er prüft keine tatsächlich gezeichneten Pixel. Die Postfach-Tests nutzen ausschließlich Beispieldaten. Live-Abgleich und Tests auf einem Android-Gerät bleiben offen.

## Änderungen in 1.0.7

Gesundheit übernimmt die fünf Reiter und die Tageskarte aus src/routes/_authenticated/health.tsx, HealthDay, HealthToday und HealthDays. Der Verlauf nutzt health_entries aus dem bestehenden Konto und lädt in Seiten zu 500 Einträgen. Fehlende Messungen zählen nicht zum Durchschnitt. Die manuelle Eingabe ändert nur ausgefüllte Messfelder und die Tagesquelle. Eine Gewichtsangabe aktualisiert auch das Profil. Wasser, Stimmung, lokale Schlafkorrekturen und das Schrittziel liegen je Konto in SecureStore. Sie werden nicht in den Browser übertragen.

Unter Gesundheit → Quellen lässt sich ab Android 14 nach Freigabe eine Vorschau der heutigen Schritte, aktiven Energie und Schlafminuten lesen. Nur ausgewählte Messwerte gehen nach Bestätigung an Supabase. Health Connect erhält keine Schreibzugriffe. Der Import wird nicht im Hintergrund gestartet. Die drei Leseberechtigungen und der Erklärungstext für die Android-Systemeinstellungen werden über withFog.cjs eingebunden. Für eine Veröffentlichung sind die erforderlichen Health-Connect-Erklärungen und der Datenschutztext im Play-Konto zu prüfen. Das Modul wurde kompiliert, die Systemdialoge und Messungen sind noch nicht auf einem Gerät abgenommen. Automatischer Uhrenimport, die vollständigen Fitnesswerkzeuge und weitere Karten der Website sind offen.

### Aktualisierungen

Beim Wechsel in den Vordergrund lädt die App Kontodaten und jeweils sichtbare Bereiche erneut, unter anderem Profil, Programme, Rangliste und Gesundheit. Supabase Realtime setzt die entsprechende serverseitige Freigabe voraus. Neue Layouts brauchen einen nativen Build.

Der vorbereitete Workflow .github/workflows/alo-expo-android.yml gehört ins bestehende Webrepository. Nach Aufnahme in GitHub erstellt er bei relevanten Pull Requests und Änderungen auf main Testpakete. Er prüft die in sync-web.cjs aufgeführten gemeinsamen Module und übernimmt ihre aktuelle Version in die Build-Kopie. web-changes.txt im Artefakt listet Änderungen auf, die auf Android nachgeprüft werden müssen. Änderungen an HTML, CSS und React-Webkomponenten werden nicht automatisch nach React Native übersetzt. Der Workflow ist lokal vorbereitet und wurde nicht auf GitHub ausgeführt. Er veröffentlicht keine App. Testsignaturen sind nicht für den Play Store vorgesehen.

Im vollständigen Repository zuerst node sync-web.cjs ausführen. Mit node sync-web.cjs --write werden die ausdrücklich gemeinsam genutzten Dateien aus src/lib aktualisiert. Der Expo-Ordner im ZIP enthält bereits die übernommenen Module und kann ohne das Webprojekt gebaut werden. Nach dem Build prüft python3 verify-packages.py die ARM64-Bibliotheken, beide nativen Module und den identischen JavaScript-Build in APK und AAB. Für die automatisierten Tests alle Dateien mit Endung -check.cjs und -check.mjs mit Node 24 ausführen. health-check.mjs simuliert Supabase und nutzt keine echten Gesundheitsdaten.

## 1.0.8 · Mira-Verlauf

Der Verlauf nutzt die Suche, Vorschauen, Sortierung und Wochenzählung aus dem Webprojekt. sync-web.cjs übernimmt zusätzlich die Titelbildung aus src/apps/mira und ersetzt den Regex-Lookbehind für Hermes. Ordner und angeheftete Gespräche bleiben im verschlüsselten Speicher des jeweiligen Kontos auf dem Gerät. Der Filter „Mit Trainingsplan“ berücksichtigt nur bereits strukturiert abgelegte Pläne. Der aktuelle native Textchat erstellt solche Pläne noch nicht. Cloud-Gespräche sind weiterhin getrennt. search-check.mjs vergleicht im Webrepository die Titel mit dem Original. Auf Android noch Suchsprung, Tastatur, lange Listen und Schriftgrößen prüfen.

## 1.0.9 · Mira-Eingabe

Über Plus lassen sich die Werkzeugtexte und UTF-8-Dokumente in einen bearbeitbaren Entwurf einfügen. Die Android-Systemauswahl braucht keine allgemeine Speicherberechtigung. Maximal 128 KB und 6.000 Zeichen einschließlich Entwurf. Nach dem Senden wird der eingefügte Inhalt als normaler Nachrichtentext verarbeitet und gegebenenfalls im lokalen Verlauf gespeichert. Der bestehende Endpunkt /native/mira verarbeitet ausschließlich Text. Bilder, PDF, Kamera, Vision und Konnektoren sind in diesem Menü noch offen.

Die Wellenform startet ein Sprachgespräch. Android verarbeitet die Sprache je nach Systemeinstellungen auch über einen Onlinedienst. Fertig erkannte Sätze werden automatisch an Mira gesendet. Während der Wiedergabe pausiert das Mikrofon. Die mittlere Taste unterbricht, X beendet das Gespräch. Beim Wechsel in den Hintergrund wird die Aufnahme gestoppt. Minimieren siehe 1.0.10. Sprachgesteuertes Unterbrechen fehlt. Auf Geräten noch Mikrofonfreigabe, Bluetooth, Unterbrechungen, Dateiauswahl und Vergleich der Animationen prüfen.

Der Client hält die Nachrichten- und Bytegrenzen der bestehenden Schnittstelle ein. Bei HTTP 401 wird die Sitzung des aktuellen Kontos erneut geprüft und die Anfrage höchstens einmal wiederholt. Netzwerkfehler lösen keinen automatischen Neuversand aus. request-check.mjs simuliert diese Fälle. verify-packages.py prüft zusätzlich das native Modul AloTextPicker.

## 1.0.10 · Verkleinertes Sprachgespräch

Der Pfeil oben links verkleinert den Sprachdialog. Die eigene Zeile über den Seiten zeigt den Mikrofonstatus. Antippen öffnet den Dialog, der rote Knopf beendet ihn. Sprachnachrichten gehen ausschließlich über die Mira-Schnittstelle, auch während andere Seiten sichtbar sind. Wechsel des Mira-Chats oder Fokus auf Miras Texteingabe beendet das Sprachgespräch. Beim Wechsel in den Hintergrund stoppt das Mikrofon. Zum Fortsetzen die Mikrofontaste drücken.

Die aktuelle Zeile im Transkript wird größer dargestellt. Das gesprochene Wort wird markiert, sofern die Android-Stimme Wortgrenzen liefert. Die Aufteilung stammt aus src/lib/mira-voice-transcript.ts. voice-check.cjs simuliert Aufnahme, Minimieren, Wiederherstellen, Wortgrenzen und den Wechsel in den Hintergrund. Realgeräte, Animationen, Kontrollzentrum per langem Tastendruck und Wechselwirkungen mit weiteren Dialogen bleiben zu prüfen.

## 1.0.11 · Kontrollzentrum und Universum

Das Kontrollzentrum öffnet sich in Alo-Apps über den Schieberegler oder nach 480 ms Druck auf die verkleinerte Sprachleiste. Die Liste laufender Aktivitäten kennt derzeit Miras Sprachgespräch. Timer, Anrufe und wartende Aufgaben fehlen. Das Erscheinungsbild und die Android-Tippreaktionen gelten bisher für die neu hinzugefügten Bedienelemente. Die übrigen Ansichten behalten ihr bisheriges Design.

Alltag, Schule, Gym, Gaming und Nacht lassen sich im Dashboard auswählen. Die Zeitsteuerung verwendet die Originalfunktion spaceAt und die vier originalen SVG-Hintergründe. Die Auswahl wird lokal nach Konto gespeichert. Die Synchronisation der Einstellungen mit dem Webkonto, weitere Widget-Seiten und alle Web-Verknüpfungen stehen noch aus.

Alo Universum zeigt sieben native Ziele und bis zu acht Freunde aus der vorhandenen Freundesliste. Ziehen dreht und kippt die Bahnen. Erstes Antippen wählt aus, erneutes Antippen öffnet die App oder den Nexus-Chat. Dabei kann der vorhandene Supabase-Aufruf einen Direktchat anlegen. Die Mitte zeigt das Profil-Level. Die gesonderten Lebensfähigkeiten und ihre Planeten-Effekte fehlen. Die Prüfung per control-check.mjs und render-check.cjs simuliert die Anzeige und die Zeitwechsel. Keine Gerätemessung, kein Zugriff auf echte Kontakte im Test.

## 1.0.12 · Hell, Dunkel und Automatisch

Die im Kontrollzentrum gewählte Darstellung gilt jetzt für die angemeldete App-Oberfläche mit Mira, Dock, App-Bibliothek, Nexus, Postfach, Health, Trainingsansichten, Marketplace und Profil. Automatisch folgt dem von Android gemeldeten Farbschema. Die Auswahl bleibt lokal pro Konto. Anmeldung, Sprachdialog, Universum, Bilder und Spielfiguren behalten ihre eigenen Farben. Der Android-Nebel ab API 33 verwendet die Tages- und Nachtformeln des Webprojekts. Ältere Geräte färben stattdessen die animierten Nebelbilder ein. Teile der hellen Palette sind nativ abgeleitet und noch visuell zu prüfen.

theme-check.mjs prüft 80 Farbpaare und im vollständigen Repository die Tages- und Nachtwerte aus alo-horizon.css. render-check.cjs simuliert den Moduswechsel mit Eingabewert, Schaltflächen, Meldungen, Verlauf und Horizont. Eine Abnahme am Gerät, einschließlich Systemmodus, Tastatur und Statusleiste, steht noch aus. Die Tonauswahl steuert die umgestellten Android-Tippflächen. Die Vibrationsauswahl gilt auch für Satzpausen und Trainingsprogramme.

## 1.0.13 · Marketplace

sync-web.cjs übernimmt den offiziellen Katalog, Empfehlungen, Suche, Rechnerlogik und Grafiken aus dem Webprojekt für den nächsten Build. Neonhain ist ausgenommen. Änderungen auf der Website erreichen eine installierte App erst mit einem neuen App-Release. Kategorien, Merkliste, Interessen und Verwaltung sind nativ. Lokale Einstellungen, Werkzeugdaten und Installationen sind kontogebunden und werden nicht zwischen Geräten synchronisiert.

Freigaben erfordern eine bestätigte Freundschaft, veröffentlichte Admin-Einträge die Rollenprüfung. Die App rendert unterstützte Datenbausteine einschließlich Quiz, Timer und Rechner ohne fremden Programmcode. Die lokalen Werkzeuge sind teilweise umgesetzt. Spielcover sind keine spielbaren Ports. Weitere Zielseiten, vollständiger Editor, eigene Apps und zusätzliche Spieltypen bleiben offen. marketplace-check.mjs und render-check.cjs prüfen Logik und Komponenten mit Testdaten. Ein Live-Abgleich und ein pixelgenauer Vergleich auf Android stehen aus.

## 1.0.14 · Spiele und Marketplace

Die Spieleübersicht nutzt die vier ursprünglichen Cover sowie Filter, Sortierung und Katalogtexte aus dem Webprojekt. sync-web.cjs prüft auch diese Quellen bei jedem Build. Favoriten und die letzte Öffnung von Schach werden pro Konto lokal gespeichert. Die Infos beschreiben die Webspiele. Auf Android läuft bisher Schach zu zweit am Gerät. Mira-Bot, weitere Spiele, Hub und Abgleich der Favoriten mit der Cloud sind offen.

Die Marketplace-Suche trennt verfügbare und enthaltene Apps. Unterstützte Ziele öffnen direkt aus der Liste. Merkliste und ähnliche Apps sind in der Übersicht bzw. im Detail verfügbar. Die Kacheln verwenden die Farbformeln aus marketplace-compact.css mit angenäherten Android-Akzentwerten. Kein pixelgenauer Gerätevergleich, keine automatische Auslieferung.

## 1.0.15 · Alo Schach

Spiele → Alo Schach öffnet die native Schachansicht. Die Partie bleibt lokal pro Konto im Android SecureStore. Wer gegen Mira spielt, kann Weiß oder Schwarz übernehmen. Die Zugberechnung läuft offline und gibt die Oberfläche zwischen den Kandidatenzügen frei. Pause, Brettdrehung, Rücknahme, Umwandlung, Zugauswahl im Verlauf und vier Übungen sind integriert. Die Übungen überschreiben die Partie nicht.

sync-web.cjs übernimmt die Figurenpfade und die Bewertungs- und Suchfunktionen aus private-game-preview/chess.html sowie die Übungsstellungen aus src/lib/chess-practice.ts. Die Android-App enthält keine HTML-Spielansicht. chess-check.cjs vergleicht im vollständigen Repository vier Stellungen mit der Webfunktion und prüft die Übungen und die Wiederherstellung. render-check.cjs simuliert Eingaben auf dem Brett. Die Tests ersetzen keinen Gerätevergleich. Fotoanalyse, Stockfish und die vollständige Tastaturbedienung fehlen. Der vorbereitete Workflow berücksichtigt Änderungen an der Schachvorlage. Er ist lokal und verteilt keine Updates an Geräte.


## Nächster Paritätsschritt · Spotlight (noch nicht veröffentlicht)

Die App-Bibliothek hat wie das Web oben „Überall suchen“. Ein rechnerischer Ausdruck wie `1+1=` oder eine unterstützte Einheit wie `90 min in h` zeigt schon im App-Filter ein echtes Sofortergebnis; Eingabetaste und Schaltfläche übernehmen den Suchtext in Spotlight. Der kompakte Suchdialog öffnet die nativ vorhandenen Apps. Das Ergebnis kann auf Android ausdrücklich kopiert werden. Der identische, begrenzte Web-Rechner wird durch `sync-web.cjs` übernommen. Keine KI-, Netzwerk- oder Datenbankanfrage; keine Suchhistorie. Die synchronisierte Konto-Generation invalidiert alte Modal- und Kopieraktionen unmittelbar beim Kontowechsel, auch bei A → B → A. Ein bereits im vorherigen Konto ausdrücklich ausgelöster, unpersönlicher Rechenwert in der Systemzwischenablage wird nicht nachträglich gelöscht.

`spotlight-check.mjs` prüft die gemeinsamen Rechen-/Einheitenregeln, ungültige Ausdrücke, Übernahme des Web-Quelltexts und Kontolease. Die JSX-Komponententests prüfen die 320/390-Breiten, Hell/Dunkel, tatsächliches Suchergebnis, Navigationsaktion, Dialogübergabe und den Aufruf des Clipboard-Bridges mit synthetischen Konten. Der Android-Artefaktcheck verlangt die Clipboard-Methode in beiden Paketen. Noch offen: echtes Android-Gerät mit gleicher Anzeigegröße, TalkBack, Tastatur/Insets, systemweites Kopieren/Einfügen und Hermes-Lokalformat; vollständige kontogebundene Suche, Schnellaktionen, Metronom und private Cloud-Treffer wie im Web sind nicht implementiert.

## 1.0.16 · Bibliothek, Nexus und Einstellungen

Die App-Bibliothek enthält 22 Ziele. Unter Training und Gesundheit sind jetzt Laufverlauf, Calisthenics-Pfade mit Bestwerten und ein Coach-Einstieg verfügbar. Der Coach übergibt auf Wunsch einen Entwurf an Mira. Er sendet ihn nicht automatisch. Wettkampf zeigt Duelle, Battle-Liga die Elo-Tabelle und Saison die eigenen Saisonwerte und den Kalender. Alo Sports lädt Spielpläne und Tabellen von OpenLigaDB und TheSportsDB. Der GTA VI Hub bietet Orts- und Fahrzeugsuche und lokale Spielnotizen. Neonhain bleibt ausgenommen, der dritte Standardplatz im Dock bleibt Training.

Nexus zeigt Vorschauen und gruppiert Unterhaltungen. Der Posteingang lädt Nachrichten über die im Web verwendeten Fremdschlüssel mit einem Rückfall auf Einzelvorschauen. Ungelesene Nachrichten zählen ab der letzten auf diesem Gerät angezeigten Nachricht, höchstens 99+. Die letzten 100 Lesemarken und die per langem Drücken ausgewählten Favoriten sind kontogebunden und lokal. Das Profil zeigt Banner, Fortschrittsring und Werte. Die zwölf Einstellungsbereiche verwenden die Webgrafiken und die Websuche. Die Freigabe der Tageswerte ändert nach Bestätigung das Feld share_activity im eigenen Profil. Banner, Töne und Darstellungsmodus bleiben auf dem Gerät.

Offen bleiben insbesondere GPS-Aufzeichnung, der eigenständige Coach-Dialog, Live-Duelle, Shop, vollständige Sportdetails und Hub-Karten, Nexus-Medienversand, geräteübergreifende Einstellungen und die vollständigen Unterseiten. Die JSX-Tests mit simulierten Breiten prüfen Komponenten und Interaktionen. Für die optische Freigabe sind echte Android-Aufnahmen mit passender Displaydichte und demselben Konto nötig.

## 1.0.17 · Einstellungsseiten und Nexus

Die zwölf Kategorien öffnen eigene Ansichten mit Titel und Zurück-Navigation. Der Suchtext bleibt beim Zurückgehen erhalten. Die Titelgrafiken orientieren sich an SettingsCover, die Zeilen für Sound, Vibration und Aktivitätsfreigabe an ToggleRow. Sound und Vibration verwenden die vorhandenen Geräteeinstellungen. Die Aktivitätsfreigabe erfordert weiterhin eine Bestätigung.

Unter Profil & Konto lässt sich der Anzeigename bearbeiten. Nur Speichern schreibt in profiles.display_name. Der Client prüft die Sitzung vor und nach dem Schreiben und vergleicht den ursprünglichen Namen beim Update. Bei einem Konflikt bleibt der Entwurf bestehen. Zurücksetzen übernimmt den geladenen Profilwert. Es wird kein Foto verändert.

In Nexus scrollt nur die Unterhaltungsliste. Suche und Filter bleiben über der Liste. Die Tests simulieren zwei Breiten und beide Farbschemata. Ein Abgleich am Gerät, der Test mit zwei echten Sitzungen und die in 1.0.16 genannten offenen Funktionen stehen aus.


### Integrierte Ergänzungen

Das Profilbanner, der Rahmen und der Bildausschnitt nutzen die vorhandene kontogebundene Einstellung `profile-look` mit erwarteter Konto-ID und Revision. Ein vorhandenes eigenes JPEG bleibt erhalten; ein neues Bild wird weiterhin im Web hochgeladen. Die Namensänderung benötigt eine gültige Nicht-Gast-Sitzung und einen exakt passenden bisherigen Namen; bei Konflikten bleibt der Entwurf bestehen. Andere gerätebezogene Einstellungen werden nicht als kontosynchron ausgegeben.

Mira bewertet Antworten im eigenen lokalen Chatverlauf, temporäre Chats bleiben flüchtig. Bewertungen werden nicht an den KI-Anbieter übertragen. Die deterministischen Web-Folgefragen füllen nur den Composer, niemals die Senden-Aktion. Vorlesen wartet begrenzt auf die Android-Sprachausgabe, ohne privaten Text in eine noch nicht initialisierte Engine zu legen. Der tatsächliche Ton und die gesamte visuelle Gleichheit sind weiterhin separat auf dem Gerät nachzuweisen.

### Übungsbibliothek: mobile Web-Referenz

Native Übungsbibliothek mit Weiter-mit-Karte, zweispaltigen farbigen Übungskarten, echten Bestwerten/letzter Einheit, Suche über Übung/Skill und direktem Calisthenics-Pfad. Die gemeinsame Web-Such-, Datums-, Mengen- und Pfadlogik wird von sync-web.cjs übernommen. Die Unterstützung ist auf die vorhandene native Standard-Glacier-Farbwelt in Hell/Dunkel beschränkt. Sterne sind pro Konto auf diesem Gerät im SecureStore gespeichert; keine Web-Cloud-Synchronisierung der Favoriten. Die Web-Zählart wird ausdrücklich als Referenz angezeigt, Workout bleibt bis zur gesonderten Geräteabnahme manuell. Keine Sensor- oder XP-Freigabe, keine Migration. Die isolierte Bildschirmprüfung enthält das gemeinsame synthetische Push-Up-Beispiel und ist erst nach realer Capture-Ausführung ein Gerätebeleg.

### Werkzeuge: eigenständiger nativer Katalog

Die Bibliothek, Dock und Spotlight erreichen eine eigene Werkzeuge-App. Alle 42 standardisierten Einträge und sechs Gruppen stammen aus der Web-Registry. Suche, bis zu sechs Favoriten und vier letzte Werkzeuge sind gerätelokal und kontogebunden. Hantelscheiben mit Auswahl/Ziel/Rampe, Aufwärmen mit geführtem Timer und Text-/Zwischenablagewerkzeug funktionieren lokal. Der Maximalkraft-Rechner bietet Berechnung und Lasttabelle, noch keinen Verlauf, Rang oder Trend. Die 38 weiteren Einträge sind sichtbar und ausdrücklich nicht verfügbar. Keine WebView, Datenbankmigration, Anbieter oder Kosten. Echte Geräteabnahme und weiterer Funktions-/Designabgleich bleiben offen.

### Alltagstools und Oberflächenabgleich

Einkauf und Countdowns nutzen gemeinsame Web-Sortier-/Tageslogik. Native speichert bis zu 25 Einträge pro Werkzeug/Konto lokal mit serialisierter Read-Modify-Write-Warteschlange und Prüfung der aktuellen Route/Konto-Epoche; kein fremder Kontozugriff und kein automatisches Überschreiben unlesbarer Daten. Abhaken, Abschließen, Löschen/Rückgängig, Datum und farbige Countdowns funktionieren lokal. Rezept-Portionsrechner verwendet exakt die Web-Logik; kein gespeichertes Kochbuch/keine Einkauf-Übergabe. Die drei Tools sind ehrlich als Teilfunktion markiert. Bibliothek und Nexus folgen konkreten beobachteten Abweichungen und Web-Stilen; Kontrollzentrum bleibt per Longpress/TalkBack und aus Mira erreichbar. Kein Produktiv-Backendwechsel: nur die opt-in Visual-Fixture nutzt einen separat kopierten Testkonfigurationsmodus am synthetischen Backend; reale Tools- und 1RM-Screenshotpaare müssen nach Merge ausgeführt werden.

### Schule, Lauf/Kraft, private Mira-Aktionen und Dock

Noten und Punkte mit identischen Web-Rechenfunktionen, lokaler Fachliste/50 Einträgen, Zielnote und Rückgängig; Lernkarten aus Text bis 25 mit Vorschau, gerätelokaler Speicherung und manueller Wiederholung; Lauf/Kraft mit acht Lauf-/Stationsrunden, 16 manuellen Zeitmarken und bis 15 bestätigten lokal gespeicherten Ergebnissen. Alle drei sind Teilfunktionen, kein Cloudsync, kein XP und keine Fortsetzung einer geschlossenen laufenden Stoppuhr. Mira teilt dieselbe serialisierte, kontogebundene Gerätespeicherung: neun ausdrückliche Befehlsarten für Einkauf/Countdown/Noten/Lernkarten und Laufzeit-Anzeige. Die lokalen Befehle und Antworten bleiben bei späteren Provideranfragen ausgeschlossen; Ergebnisse werden erst nach dem tatsächlichen Speicher-Readback angezeigt. Kein automatischer Anbieteraufruf. Dock verwendet für die Default-Glacier-Farbwelt die Web-Near/Far-Bereichsfarben (tatsächliche Seite statt ausgewählter Pin) und Web-nahe Maße; weitere Farbprofile bleiben offen. Echte Geräteabnahme und vollständige Parität noch ausstehend.

## 1.0.18 · Übungszählung und Universum

Unter Übungen lassen sich Push-Ups und Sit-Ups mit einer Berührung des Zählkreises zählen. Halteübungen nutzen auf Wunsch eine Stoppuhr. Im automatischen Modus beginnt der erste Satz nach drei Sekunden. Beim Erreichen des Ziels wechselt die Ansicht zur Pause oder zum Ergebnis. Pausierte Zeiten zählen nicht als Haltezeit. Das Speichern bleibt ein eigener Schritt.

Die Bewegungserkennung für Kniebeugen und die Kombination aus Berührung und Bewegung für Burpees sind experimentell und müssen ausdrücklich ausgewählt werden. Die Android-Brücke wertet den Wechsel der Y-Beschleunigung unter die negative und über die positive Web-Schwelle aus. Nur ein abgeschlossenes Ereignis mit der Kennung des laufenden Satzes erreicht JavaScript. Keine Rohdaten werden gespeichert. Die Zählung verwendet dieselben Mindestabstände wie useExerciseEngine. Bei fehlendem Sensor pausiert das Training für die manuelle Fortsetzung. Vor dem Speichern die Anzahl prüfen.

Unter Werkzeuge öffnet Alo Universum die vorhandene native Planetenansicht mit Konto, Level und Freundesnavigation. Zurück führt zur Werkzeugliste. Der Eintrag bleibt als Teilfunktion gekennzeichnet.

Notion AN-008–010, DE-028 und WT-03 bleiben teilweise offen. Noch ausstehend sind insbesondere der Vergleich der Trainingsansichten mit identischen Daten, das Testen auf echten Android-Geräten mit unterschiedlichen Sensoren und Ausrichtungen, Kamera/Formbewertung, das Verhalten bei Displaysperre und der direkte Universum-Einstieg über Mira und Spotlight.

Der Bildvergleich #26 von Build 160 (cf5ac4b4, 390 × 800) zeigt auf Android fehlende Trainingsreiter, fehlenden Glow und schmalere Seitenränder. TrainingTabs übernimmt die fünf Ziele aus TopNav und zentriert den aktiven Reiter. Die Übungsseite verwendet im Telefonformat 24 Punkte Seitenabstand, eine breitere Startfläche und einen warmen Hintergrundverlauf. Der erneute Gerätevergleich steht aus.

## 1.0.19 · Metronom und Glücksrad

Im Werkzeugkatalog starten. Das Metronom speichert das Tempo je Konto auf dem Gerät. Medienlautstärke vor dem Start prüfen. Bei einem App-Wechsel muss der Ton aufhören. Anschließend erneut starten und mit 30 und 240 BPM sowie wechselnden Taktarten testen.

Das Rad übernimmt die Web-Berechnung aus workout-wheel.ts und lädt Übungen und eigene Bestwerte über Supabase. „Los geht’s“ öffnet die Trainingsansicht. Ein vorhandener Entwurf hat Vorrang. Pro Satz sind im nativen Training höchstens 100 Wiederholungen bzw. Sekunden möglich. Drehung auch mit reduzierter Bewegung prüfen. Ohne Katalog ist das Rad mit Richtwerten nutzbar, der Trainingsstart entfällt.

Mira lokal mit „Öffne das Glücksrad“ oder „Metronom öffnen“ testen und die angezeigte Schaltfläche antippen. Spotlight bietet beim Werkzeugnamen denselben Einstieg. Das gilt auch für Maximalkraft, Hantelscheiben, Aufwärmen und Lauf und Kraft. Beide Wege öffnen nur den Dialog.

## 1.0.20 · Nexus, Apps und Einstellungen

Nexus nutzt die gemeinsamen Regeln aus nexus-notifications.ts. Beim langen Drücken auf einen Raum lassen sich Hinweise für dieses Konto auf dem Gerät stummschalten. Eine neue Nachricht im bereits geladenen Gespräch zeigt bei geöffneter Liste im Vordergrund kurz einen allgemeinen Hinweis. Die Vorschau und der Ungelesen-Zähler aktualisieren sich auch bei stummen Räumen. Ein leerer Ring bedeutet, dass die Anzahl unbekannt ist. Kein System-Push.

Für den Gerätevergleich bei 320 und 390 Pixeln sowie großer Schrift jeweils beide Farbschemata prüfen. In der App-Übersicht leere Suche, Suche ohne Treffer, Spotlight und Bearbeiten vergleichen. In den Einstellungen Abstände, Trefferzahl und mehrzeilige Untertitel prüfen. App-spezifische Detailseiten bleiben teilweise offen.

## 1.0.21 · App-Einstellungen

In den Einstellungen unter Apps oder über die Suche nach „Grafik Steuerung“ den Eintrag Spiele wählen. Für die vier Einträge im nativen Katalog werden Steuerungshinweise und reduzierte Menübewegung je Spiel und Konto auf diesem Gerät gespeichert. Die Schalter wirken auf die Spielinformationen und im Schach-Pausenmenü. Die Spielgeschwindigkeit bleibt unverändert. Drei Spiele haben bisher nur Informationsseiten. Gerätesynchronisierung und Konfliktauflösung fehlen.

Die Suche nach „Smartwatch“ öffnet die Health-Einstellungen mit dem vorhandenen Health-Connect-Import und der manuellen Eingabe. „Uhr merken“ speichert nur die Geräteauswahl auf diesem Gerät. Es gibt keine Bluetooth-Kopplung, keine automatische Übertragung und keinen Watch-Dateiimport. Das Einlesen und Speichern von Gesundheitswerten erfordern die vorhandenen ausdrücklichen Aktionen. Tests verwenden synthetische Daten.

### 1.0.22 · Smartwatch-Dateiimport

Unter Health → Quellen oder Einstellungen → Apps → Alo Health im Abschnitt Smartwatch **Datei importieren** wählen. Die Android-Dateiauswahl liest UTF-8 bis 128 KiB. CSV enthält Datum und Schritte, etwa `01.02.2026;4200`, optional mit Kopfzeile `Datum;Schritte`. Ein einzelner Schrittwert gilt für heute. JSON enthält einen Tag, etwa `{"date":"2026-02-01","activeCalories":300,"sleepHours":7.5}`. Ohne Datum gilt der lokale Tag. Der gemeinsame Webparser benötigt in JSON mindestens einen positiven Wert.

Die Vorschau zeigt höchstens die ersten 31 Tage. Ungültige oder doppelte Tage verhindern den Import. Erst **Im Alo-Konto speichern** schreibt die angezeigten Messwerte in health_entries und setzt die Tagesquelle auf watch. Fehlende Messwerte bleiben erhalten. Bei Teilfehlern erscheinen nur unbestätigte Tage erneut. Bereits übertragene Daten werden durch Verwerfen nicht zurückgesetzt. Kein automatischer Dateizugriff und keine Bluetooth-Kopplung.

Parser und Speichervorgang mit `node --experimental-strip-types native-watch-import-check.mjs`, Bedienung mit `node render-check.cjs` prüfen. Beide nutzen synthetische Daten.

### 1.0.23 · Health → Schlaf

Die Erholungskarte und das Diagramm verwenden die letzten sieben lokalen Kalendertage. Nur positive Schlafminuten im Alo-Konto zählen als Messung. Die Balken zeigen auf Zehntelstunden gerundete Werte, die Schlafschuld verwendet die ursprünglichen Minuten. Fehlende Nächte bleiben gestrichelt. Ohne Werte öffnet **Schlaf erfassen** den manuellen Eintrag. Das Schrittziel im Schlaf-Tab und unter Aktivität nutzt denselben lokalen Kontoschlüssel.

Die Berechnungen aus sleep-log und extra-features werden über sync-web.cjs abgeglichen. Der JSX-Test in render-check.cjs prüft Jahreswechsel, Datenlücken, Skala, Eingabe und Zielwahl ohne echte Gesundheitsdaten.

### 1.0.24 · Health → Fitness → Gelenke & Belastung

Die kompakte Karte zeigt vier Gelenkgruppen, aufeinanderfolgende Belastungstage, den Trend und sieben Tagesbalken. Die Werte sind Trainingsschätzungen. Grundlage sind gespeicherte Übungen des angemeldeten Kontos aus den letzten sieben lokalen Kalendertagen. Die Karte liest keine lokalen Selbsteinschätzungen und schreibt keine Gesundheitsdaten. Bei Fehlern kann die Abfrage wiederholt werden. Der Bereich **Berechnung & Datenstand** erklärt die Quelle.

sync-web.cjs übernimmt die Berechnung aus recovery-calendar.ts mit den bereits synchronisierten Calisthenics-Daten. render-check.cjs prüft die Kontoabfrage, Seitenwechsel nach 500 Datensätzen, Datenlücken, Wiederholung, Trends und Details mit synthetischen Daten. Der Offline-Emulator verwendet weiter die isolierte Navigation für Health Connect.

### 1.0.24 · Mira, Übungen und Gym

- Mira → Seitenleiste → Mira Agent oder Mira Code. Native Motive aus HorizonScenes und 29 Code-Skills. Über **Mehr zum Auftrag** lassen sich Textdateien einfügen und kurze Aufgaben pro Konto auf diesem Gerät merken. Dateiinhalt vor dem Senden prüfen. Ungespeicherte Eingaben und Antworten gehen beim Schließen verloren.
- Mira Agent kann lokale Rechen- und Trainingsbefehle wie `1RM 60 kg x 5` ausführen. Lokale Ergebnisse werden aus nachfolgenden KI-Anfragen herausgehalten. Für andere Textaufträge und Codevorschläge wird nach Bestätigung der vorhandene Alo-Endpunkt für Gemini verwendet. Mira Code kann den gespeicherten Repository-Namen ausdrücklich abrufen. Es gibt keinen Zugriff auf GitHub-Dateien, keine automatischen Commits oder PRs, keine Browser- oder Computersteuerung und keine Testausführung für generierten Code.
- Die Übungsvorschau startet ab 60 Prozent Sichtbarkeit im Bildschirm. Die Figur entspricht der Übungsfamilie. Reduzierte Bewegung wird respektiert.
- Health → Fitness → Gym-Besuche. Kalender und Datumslogik stammen aus der Web-App. Die Anzeige liest mit gym_get_visits. Nur die Bestätigung unter dem ausgewählten Tag löst gym_set_visit aus. Ein entfernter Besuchsmarker lässt Trainingssätze unverändert.
