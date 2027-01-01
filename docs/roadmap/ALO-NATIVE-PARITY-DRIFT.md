# Native Alo: Build- und Paritätsabgleich

Ausgang: `expo/` ist ein unabhängiger nativer React-Native-Client. APK und AAB aus demselben ARM64-Build sind prüfbar, aber kein automatischer Beweis für Web-Gleichheit. Eine native Veröffentlichung benötigt eigene getestete und stabile Signatur; die vorhandenen GitHub-Testpakete werden nicht automatisch verteilt.

## Bestehender verifizierter Stand

- `sync-web.cjs` übernimmt ausdrücklich plattformneutrale Logik und geprüfte SVG-Ausschnitte. Der Formatter ist identisch zu Web gepinnt; Erzeugung und Prüfung vergleichen dieselben Bytes.
- Der Expo-Workflow erzeugt `web-changes.txt` und Testpakete. `PARITY.md` führt offene Bildschirm-/Verhaltensprüfungen. Direkte JSX-Simulationen und Geometriemessungen sind keine echten Android-Screenshots.
- Neue Webfunktionen können _nicht_ automatisch aus React-/CSS-Elementen nach React Native übersetzt werden. Fehlende Funktionen und nicht implementierte Ansichten werden pro Build sichtbar geführt.

## Nächste CI-Aufteilung (Entwurf, noch nicht aktiviert)

Der derzeitige Expo-Workflow startet bei allen Änderungen in `src/**`, `public/**`, `supabase/migrations/**` und `expo/**`. Dadurch wird auch für unabhängige Web-PRs ein ARM64-Build angestoßen. Keine Änderung der jetzigen CI-Pflicht in diesem Paritätspaket.

1. Dieselbe Auslösermenge behalten, aber in einem kleinen vorgeschalteten Prüfjob den Main-/PR-Diff und die _tatsächlich_ vom Generator gelesenen Dateien ausgeben. Die Generator-Eingabeliste muss aus den realen Leseaufrufen stammen, nicht aus einer zweiten manuell gepflegten Liste; Änderungen am Generator, an der Formatter-Konfiguration oder unbekannte/fehlende Diff-Basis sind Build-pflichtig bzw. müssen fehlschlagen statt unbemerkt übersprungen zu werden.
2. Native Dateien, direkt geteilte Module/Assets, Datenbank-, Auth- und Native-Mira-Serververträge bleiben konservativ buildpflichtig. Reine Web-Ansichten bleiben als explizite Paritätsänderung im Bericht. Eine unklassifizierte Änderung erzwingt vollständigen Build.
3. Der Bericht muss pro Änderung Datei, Klasse, Native-Port-Status und zu prüfende Ansicht deterministisch enthalten. Alle Web-Prüfungen und bisherigen Native-Checks erhalten; ein Native-Fullbuild darf nur dann entfallen, wenn die Eingabemenge nachweislich unverändert ist. Nie aus dem bloßen Fehlen eines CSS-Imports auf Funktionsparität schließen.
4. Eine neue APK/AAB-Version erst nach allen aktuellen Native-Patches, exaktem Basis-Commit, vollständigen Tests und Sicherheitsprüfung bauen. Installations-/Update-Test mit der echten vorgesehenen Signatur nur auf einem freigegebenen Gerät und Testkonto. Keine automatische Produktion, keine Bezahlvorgänge.
5. Regelbasierte Tests müssen vorher mindestens Änderungen an Expo, einem shared Input, Native-Serververtrag, CSS, Datenbankmigration und unbekanntem Diff abdecken. Eine Änderung am Generator selbst darf nie das eigene Drift-Checking umgehen.

## Erster Spotlight-Port

Der Rechner/Einheitenparser ist der identische Web-Quelltext, ausdrücklich ohne neue KI oder Cloudzugriff. Native UI übernimmt die Web-Suche am oberen Rand, die kompakte Sofortantwort mit originalem Ergebnisformat und direkte native App-Navigation; der untere Appfilter zeigt ebenfalls gültige Rechenergebnisse. Kein vorgetäuschter Provider, keine Suchhistorie. Eine Sitzungslease verhindert Modal-/Kopieraktionen des vorherigen Kontos. Private Cloud-Suche, Schnellaktionen und alle übrigen Spotlight-Features folgen getrennt. Gezielte 320/390 UI-Simulationen sind dokumentiert, echte Geräteabnahme bleibt offen.
