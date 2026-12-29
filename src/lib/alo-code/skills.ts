import { wholeToolbox } from "../mira-toolbox";

/**
 * What Alo Code already knows how to do well. The agent sees only the short list and loads the
 * instructions it needs, so a task does not pay for skills it never uses.
 */
export type CodeSkill = {
  id: string;
  name: string;
  /** One line for people and for the agent: when this helps. */
  use: string;
  group: (typeof SKILL_GROUPS)[number];
  steps: string;
};
export const SKILL_GROUPS = [
  "Vorgehen",
  "Oberfläche",
  "Daten und Server",
  "Qualität",
  "Besonderes",
] as const;
export const MAX_PINNED_SKILLS = 4;

export const CODE_SKILLS: readonly CodeSkill[] = [
  {
    id: "planen",
    name: "Planen",
    use: "Größere oder unklare Aufträge in sichere Schritte zerlegen",
    group: "Vorgehen",
    steps: `1. Schreib in einem Satz auf, was danach anders sein soll und woran man es erkennt.
2. Suche den Einstiegspunkt, die beteiligten Dateien und die vorhandenen Tests. Lies sie, bevor du dich festlegst.
3. Suche ein Vorbild: Gibt es im Projekt schon etwas Ähnliches? Übernimm dessen Aufbau.
4. Wähle den kleinsten Weg, der den Auftrag ganz erfüllt. Keine Erweiterungen auf Vorrat.
5. Ordne die Schritte so, dass jede Datei nach ihrer Änderung zu den übrigen passt: erst Typen und Hilfen, dann Nutzung, dann Tests.
6. Ist der Auftrag mehrdeutig, nimm die naheliegende Deutung und nenne sie am Ende.
7. Prüfe zum Schluss jeden Teil des Auftrags einzeln gegen deine Änderungen.`,
  },
  {
    id: "fehlersuche",
    name: "Fehler finden",
    use: "Etwas stürzt ab, zeigt Falsches oder klappt nur manchmal",
    group: "Vorgehen",
    steps: `1. Trenne Beobachtung und Vermutung: Was passiert, was sollte passieren, unter welchen Bedingungen?
2. Suche den genauen Text der Meldung oder den sichtbaren Text im Code und gehe von dort rückwärts bis zur Stelle, an der der falsche Wert entsteht.
3. Lies den ganzen Weg der Daten. Achte auf: fehlende oder leere Werte, Reihenfolge, Zeitzonen, Rundung, Groß- und Kleinschreibung, veraltete Werte in Closures, doppelte Ausführung, verschluckte Fehler.
4. Nenne die Ursache in einem Satz, der alle Beobachtungen erklärt. Erklärt er eine nicht, suche weiter.
5. Behebe die Ursache dort, wo sie entsteht, nicht das Symptom an der letzten Stelle. Kein try/catch, das den Fehler nur versteckt.
6. Suche dieselbe Ursache an anderen Stellen.
7. Ergänze einen Test, der ohne die Behebung fehlschlagen würde.`,
  },
  {
    id: "neue-funktion",
    name: "Neue Funktion",
    use: "Etwas Neues so einbauen, dass es sich wie das Vorhandene anfühlt",
    group: "Vorgehen",
    steps: `1. Finde den Ort, an dem Menschen die Funktion erwarten, und binde sie in vorhandene Abläufe ein, statt eine zweite Stelle zu schaffen.
2. Nutze vorhandene Bausteine, Datenwege, Texte und Einstellungen.
3. Denke alle Zustände mit: laden, leer, Fehler, keine Berechtigung, sehr viele Einträge, sehr lange Texte, ohne Netz.
4. Halte Logik ohne Oberfläche in eigenen Funktionen, damit sie testbar ist.
5. Verbinde alles: Route, Menü, Suche, Rechte, Übersetzungen, Hilfe. Eine Funktion, die niemand findet, ist nicht fertig.
6. Ergänze Tests für den normalen Weg und den wichtigsten Fehlerfall.`,
  },
  {
    id: "umbau",
    name: "Umbauen",
    use: "Code ordnen oder vereinfachen, ohne das Verhalten zu ändern",
    group: "Vorgehen",
    steps: `1. Halte fest, welches Verhalten gleich bleiben muss, auch Randfälle und Fehlermeldungen. Lies die Tests dazu.
2. Suche alle Aufrufer mit search_code und folder, auch in Tests, Skripten und dynamischen Zugriffen über Zeichenketten.
3. Ein Umbau pro Schritt: umbenennen, verschieben, herauslösen oder vereinfachen, nicht alles zugleich.
4. Fasse nur zusammen, was aus demselben Grund gleich ist. Zufällige Ähnlichkeit bleibt getrennt.
5. Entferne danach toten Code, unbenutzte Importe und überholte Kommentare.
6. Öffentliche Schnittstellen und gespeicherte Datenformate bleiben, außer der Auftrag verlangt es.
7. Nenne am Ende, was sich für Aufrufer ändert. Im besten Fall: nichts.`,
  },
  {
    id: "code-erklaeren",
    name: "Code verstehen",
    use: "Fremden Code erklären oder Fragen dazu beantworten, ohne zu ändern",
    group: "Vorgehen",
    steps: `1. Beginne bei README, Projektregeln, Paketdatei und Einstiegspunkt.
2. Verfolge einen echten Ablauf von der Eingabe bis zur Wirkung und nenne die Dateien mit Zeilen.
3. Erkläre zuerst den Zweck in Alltagssprache, dann den Aufbau, dann die Feinheiten.
4. Trenne, was im Code steht, von dem, was du daraus schließt.
5. Weise auf Fallen hin: versteckte Abhängigkeiten, Reihenfolgen, Sonderfälle.
6. Ändere keine Dateien, wenn nur eine Erklärung gefragt ist.`,
  },
  {
    id: "react",
    name: "React",
    use: "Komponenten, Hooks und Zustand in React oder Next.js",
    group: "Oberfläche",
    steps: `1. Prüfe Version und Rahmen (React 18 oder 19, Next.js, TanStack, Vite) und ob die Datei auf dem Server oder im Browser läuft.
2. Leite Werte beim Rendern ab, statt sie in einem zweiten Zustand mit useEffect nachzuführen.
3. useEffect nur für die Verbindung nach außen: Netz, Browser-Schnittstellen, Abos. Immer aufräumen, alle Abhängigkeiten nennen, veraltete Antworten verwerfen.
4. Definiere Komponenten nie innerhalb von Komponenten. Schlüssel in Listen sind stabile Kennungen, nicht der Index.
5. Zustand liegt so tief wie möglich. Bei Kontowechsel oder anderem Datensatz setzt ein key ihn zurück.
6. Browser-Werte wie window oder Datum nicht beim ersten Rendern auf dem Server verwenden, sonst passen Server und Browser nicht zusammen.
7. useMemo und useCallback nur, wo eine Messung oder ein Vergleich sie braucht.
8. Knöpfe in Formularen bekommen ein type. Ereignisse melden Fehler sichtbar, nicht nur in der Konsole.`,
  },
  {
    id: "gestaltung",
    name: "Gestaltung",
    use: "Oberflächen klarer, schöner und einheitlicher machen",
    group: "Oberfläche",
    steps: `1. Suche zuerst das vorhandene Gestaltungssystem: Farbvariablen, Abstände, Schriftgrößen, Radien, fertige Komponenten. Nutze diese Werte, erfinde keine neuen.
2. Eine Sache pro Bildschirm ist am wichtigsten. Sie bekommt Größe, Kontrast und Platz, der Rest tritt zurück.
3. Gliedere mit Abstand und Ausrichtung statt mit Rahmen. Keine Karte in einer Karte.
4. Wenige Schriftgrößen, Zeilen mit höchstens rund 70 Zeichen, linksbündiger Text.
5. Farbe trägt Bedeutung und steht nie allein: immer mit Text oder Symbol.
6. Ein Hauptknopf je Bereich. Beschriftungen nennen die Handlung, zum Beispiel „Bild speichern“.
7. Gestalte auch leer, laden, Fehler, gesperrt, ausgewählt und gedrückt.
8. Prüfe hell und dunkel und Breiten von 320 bis 1280 Pixel.`,
  },
  {
    id: "layout",
    name: "Layout und CSS",
    use: "Etwas läuft über, verrutscht oder passt nicht auf das Handy",
    group: "Oberfläche",
    steps: `1. Finde heraus, welche Regel wirklich gewinnt: Reihenfolge, Spezifität, Ebenen, Inline-Stile. Ändere den Besitzer der Regel, statt eine stärkere darüberzulegen.
2. Seitliches Überlaufen kommt meist von festen Breiten, fehlendem min-width: 0 in Flex oder Grid, langen Wörtern oder 100vw.
3. Grid für zwei Richtungen, Flex für eine. Abstände mit gap statt mit Rändern an Kindern.
4. Größen, die sich anpassen: minmax, clamp, auto-fit, Container Queries. Höhen möglichst nicht festlegen, Inhalte wachsen.
5. Auf Handys 100dvh statt 100vh und die sicheren Bereiche mit env(safe-area-inset-*).
6. Klebende und feste Leisten brauchen freien Platz am Ende des Inhalts.
7. Kein !important als Lösung und kein overflow: hidden, das den Fehler nur versteckt.`,
  },
  {
    id: "animation",
    name: "Bewegung",
    use: "Übergänge, Rückmeldungen und Animationen, die flüssig bleiben",
    group: "Oberfläche",
    steps: `1. Jede Bewegung erklärt etwas: woher etwas kommt, was sich geändert hat, dass ein Druck angekommen ist.
2. Bewege nur transform und opacity. Breite, Höhe, top und Schatten ruckeln.
3. Rückmeldung auf Druck in etwa 100 ms, Übergänge 150 bis 300 ms. Hinein sanft auslaufend, hinaus kürzer.
4. Nutze vorhandene Zeit- und Kurvenwerte des Projekts und die eingebauten Mittel, bevor du eine Bibliothek hinzufügst.
5. Beachte prefers-reduced-motion: Dann bleibt höchstens ein kurzes Überblenden.
6. Dauerbewegung nur, solange wirklich etwas arbeitet. Unsichtbares anhalten.
7. Alles bleibt unterbrechbar. Nie auf das Ende einer Animation warten, bevor Eingaben zählen.`,
  },
  {
    id: "barrierefreiheit",
    name: "Barrierefreiheit",
    use: "Bedienbar mit Tastatur, Vorleseprogramm und schwacher Sicht",
    group: "Oberfläche",
    steps: `1. Nimm das richtige HTML-Element: button für Handlungen, a für Ziele, label für Felder, eine h1 und geordnete Überschriften. ARIA nur, wo HTML nicht reicht.
2. Alles geht mit der Tastatur, in sinnvoller Reihenfolge und mit deutlich sichtbarem Fokus.
3. Dialoge: Fokus hinein, darin halten, Escape schließt, Fokus zurück zum Auslöser.
4. Reine Symbolknöpfe bekommen einen Namen, Schmuckbilder alt="" oder aria-hidden.
5. Kontrast mindestens 4,5:1 für Text und 3:1 für große Schrift und Bedienelemente.
6. Meldungen, die später erscheinen, mit role="status" oder role="alert". Fehler stehen beim Feld und sind damit verknüpft.
7. Ziele mindestens 44 mal 44 Pixel. Wischen und Ziehen brauchen eine Alternative.
8. Bei 200 % Schriftgröße geht nichts verloren.`,
  },
  {
    id: "formulare",
    name: "Formulare",
    use: "Eingaben, Prüfungen und Fehlermeldungen",
    group: "Oberfläche",
    steps: `1. Jedes Feld hat eine sichtbare Beschriftung. Ein Platzhalter ersetzt sie nicht.
2. Setze passende Typen und Hilfen: type, inputmode, autocomplete, enterkeyhint, maxlength.
3. Prüfe beim Verlassen oder Absenden, nicht bei jedem Buchstaben. Die Meldung sagt, was zu tun ist, und der Fokus springt zum ersten Fehler.
4. Eingaben bleiben bei Fehlern erhalten.
5. Verhindere doppeltes Absenden und zeige, dass gearbeitet wird.
6. Prüfe alles noch einmal auf dem Server. Die Prüfung im Browser ist nur Komfort.
7. Achte auf Einfügen, Leerzeichen am Rand, Komma und Punkt in Zahlen und Eingabehilfen (isComposing vor Enter).`,
  },
  {
    id: "mobil",
    name: "Handy und PWA",
    use: "Bedienung mit dem Daumen, Tastatur, Installation und offline",
    group: "Oberfläche",
    steps: `1. Entwirf zuerst für 320 bis 390 Pixel, dann breiter.
2. Wichtige Knöpfe liegen unten in Daumennähe. Nichts hängt nur an Hover.
3. Schrift in Feldern mindestens 16 Pixel, sonst zoomt das iPhone hinein.
4. Die Bildschirmtastatur verkleinert den sichtbaren Bereich: visualViewport beachten, das aktive Feld bleibt sichtbar.
5. PWA: Manifest mit Namen, Symbolen auch als maskable, start_url und Farben. Der Service Worker braucht feste Regeln, wann er Altes verwirft.
6. Speichere im Offline-Speicher nie Antworten mit persönlichen Daten.
7. Kamera, Standort und Mitteilungen erst nach einer Handlung anfragen und die Ablehnung behandeln.`,
  },
  {
    id: "texte",
    name: "Texte und Sprachen",
    use: "Beschriftungen, Meldungen und Übersetzungen",
    group: "Oberfläche",
    steps: `1. Übernimm Anrede, Ton und Begriffe des Projekts. Ein Ding heißt überall gleich.
2. Kurz und aktiv. Fehler sagen, was passiert ist und was jetzt hilft, ohne Schuldzuweisung und ohne Fachwörter.
3. Nutzt das Projekt Übersetzungsdateien, ergänze jeden Schlüssel in allen Sprachen und lass keine Texte im Code.
4. Baue Sätze nicht aus Teilen zusammen. Mehrzahl und Reihenfolge unterscheiden sich je Sprache.
5. Zahlen, Daten und Währungen mit Intl formatieren.
6. Rechne mit bis zu 40 % längeren Texten.`,
  },
  {
    id: "datenabruf",
    name: "Daten laden",
    use: "Abrufen, Zwischenspeichern und Aktualisieren von Daten in der App",
    group: "Daten und Server",
    steps: `1. Nutze den vorhandenen Weg zum Laden, zum Beispiel TanStack Query, Loader oder eigene Hooks.
2. Schlüssel für zwischengespeicherte Daten enthalten alles, wovon das Ergebnis abhängt, auch das Konto.
3. Lade gleichzeitig, was nicht voneinander abhängt. Vermeide eine Abfrage je Zeile.
4. Brich überholte Anfragen ab oder verwirf ihre Antwort.
5. Nach dem Speichern genau die betroffenen Daten erneuern. Sofort angezeigte Änderungen brauchen einen Rückweg bei Fehlern.
6. Unterscheide laden, leer und Fehler sichtbar. Wiederholen nur bei Fehlern, die vorübergehen.
7. Lange Listen seitenweise laden.`,
  },
  {
    id: "schnittstellen",
    name: "Schnittstellen",
    use: "Eigene HTTP-Endpunkte bauen oder fremde APIs anbinden",
    group: "Daten und Server",
    steps: `1. Prüfe jede Eingabe an der Grenze: Typ, Länge, erlaubte Werte. Vertraue auch fremden Antworten nicht blind.
2. Prüfe Anmeldung und Berechtigung auf dem Server für genau diesen Datensatz.
3. Passende Statuscodes und eine einheitliche Fehlerform. Keine inneren Einzelheiten nach außen.
4. Jede ausgehende Anfrage hat ein Zeitlimit. Wiederhole nur gefahrlose Anfragen, mit wachsender Pause, und beachte Retry-After.
5. Verändernde Anfragen vertragen eine Wiederholung, zum Beispiel über eine Kennung je Vorgang.
6. Webhooks: Signatur über den rohen Inhalt prüfen und doppelte Zustellung aushalten.
7. Geheimnisse nur auf dem Server und nie in Protokollen. Vorhandene Felder nicht umbenennen, neue sind freiwillig.`,
  },
  {
    id: "datenbank",
    name: "Datenbank",
    use: "SQL, Schema, Migrationen und Zugriffsregeln",
    group: "Daten und Server",
    steps: `1. Lies das Schema und alle Abfragen, die eine Tabelle betreffen, bevor du sie änderst.
2. Eine ausgeführte Migration nie bearbeiten. Immer eine neue anlegen, im Namensschema des Projekts.
3. Ändere in sicheren Schritten: hinzufügen, Daten übertragen, umstellen, erst später entfernen. Alte und neue Version der App laufen kurz gleichzeitig.
4. Sichere Regeln in der Datenbank ab: not null, unique, Fremdschlüssel, check.
5. Zugriffsregeln je Zeile für Lesen und Schreiben getrennt, standardmäßig verboten. Funktionen mit erhöhten Rechten prüfen den Aufrufer selbst und setzen einen festen search_path.
6. Werte nur als Parameter übergeben, nie in SQL-Text einsetzen.
7. Indizes passend zu Filter und Sortierung. Zusammengehörige Änderungen in einer Transaktion.
8. Sag deutlich, dass die Migration noch niemand ausgeführt hat und was vorher gesichert werden sollte.`,
  },
  {
    id: "node",
    name: "Node und Server",
    use: "Serverlogik, Hintergrundaufgaben und Skripte in Node",
    group: "Daten und Server",
    steps: `1. Prüfe Laufzeit und Modulart: Node, Edge oder Worker, ESM oder CommonJS. Auf dem Edge fehlen viele Node-Module.
2. Lies Einstellungen an einer Stelle, prüfe sie beim Start und brich mit klarer Meldung ab.
3. Jedes Versprechen wird abgewartet oder bewusst behandelt. Gleichzeitige Arbeit begrenzen.
4. Große Dateien als Stream verarbeiten. Eingaben in der Größe begrenzen.
5. Befehle ohne Shell und mit Argumentliste starten. Pfade aus Eingaben gegen den erlaubten Ordner prüfen.
6. Fehler mit Zusammenhang protokollieren, ohne persönliche Daten.
7. Beim Beenden laufende Arbeit abschließen und Verbindungen schließen.`,
  },
  {
    id: "python",
    name: "Python",
    use: "Skripte, Dienste und Datenverarbeitung in Python",
    group: "Daten und Server",
    steps: `1. Prüfe Version und Werkzeuge in pyproject.toml oder requirements: Ruff, mypy, pytest, Rahmenwerk.
2. Typangaben an öffentlichen Funktionen, dataclass oder vorhandene Modelle statt loser Wörterbücher.
3. Keine veränderlichen Vorgabewerte. Dateien und Verbindungen mit with öffnen, Pfade mit pathlib, Text mit encoding="utf-8".
4. Nur erwartete Ausnahmen fangen. Kein nacktes except.
5. Zeiten mit Zeitzone. Geld mit Decimal.
6. In async-Code nichts Blockierendes aufrufen.
7. Tests mit pytest, Beispiele über parametrize, Netz und Uhr ersetzt.`,
  },
  {
    id: "tests",
    name: "Tests",
    use: "Tests ergänzen oder unzuverlässige Tests heilen",
    group: "Qualität",
    steps: `1. Nutze Rahmenwerk, Ablage und Hilfen der vorhandenen Tests.
2. Prüfe Verhalten, das jemand bemerkt, nicht den inneren Aufbau.
3. Je Regel ein Test: normaler Fall, Grenze, Fehler. Der Name sagt, was gelten soll.
4. Ein Test muss ohne die Änderung rot sein. Überlege dir, woran er scheitern würde.
5. Ersetze nur, was außerhalb liegt: Netz, Uhr, Zufall. Keine echten Dienste.
6. In Browser-Tests Elemente über Rolle und Namen finden und auf Zustände warten, nie auf feste Zeiten.
7. Wackelt ein Test, suche die Ursache: gemeinsame Daten, Reihenfolge, Zeit, Animation. Nie überspringen, lockern oder nur wiederholen.`,
  },
  {
    id: "typescript",
    name: "TypeScript",
    use: "Typfehler beheben und Typen aussagekräftig machen",
    group: "Qualität",
    steps: `1. Lies tsconfig: strict, noUncheckedIndexedAccess, Modulauflösung und Pfade.
2. Behebe die Ursache, nicht die Meldung. Kein any, kein Ausrufezeichen, kein ts-ignore, kein doppeltes as.
3. Unbekannte Daten sind unknown und werden an der Grenze geprüft.
4. Beschreibe Zustände als unterscheidbare Varianten, damit unmögliche Kombinationen gar nicht entstehen. Prüfe die Vollständigkeit mit never.
5. Leite Typen aus einer Quelle ab, zum Beispiel mit typeof, ReturnType oder satisfies.
6. Importiere reine Typen mit import type, wenn das Projekt es so hält.
7. Du kannst den Compiler nicht starten. Gehe deshalb jede geänderte Signatur bei allen Aufrufern durch.`,
  },
  {
    id: "selbstpruefung",
    name: "Selbst prüfen",
    use: "Eigene Änderungen vor dem Abschluss kritisch lesen",
    group: "Qualität",
    steps: `1. Lies jede geänderte Datei noch einmal vollständig um die Änderung herum.
2. Prüfe Namen, Importe, Exporte, Klammern und Typen. Suche nach übrigen Verwendungen alter Namen.
3. Stelle dir drei unangenehme Fälle vor: leere Daten, zwei schnelle Klicks, Kontowechsel mitten im Vorgang.
4. Prüfe, ob etwas verloren ging, das vorher da war.
5. Entferne Reste: Testausgaben, auskommentierter Code, unbenutzte Hilfen.
6. Vergleiche mit dem Auftrag: Alles erledigt? Etwas geändert, das nicht verlangt war? Nimm es zurück.
7. Sag am Ende ehrlich, was ungeprüft bleibt.`,
  },
  {
    id: "sicherheit",
    name: "Sicherheit",
    use: "Lücken finden und schließen: Rechte, Eingaben, Geheimnisse",
    group: "Qualität",
    steps: `1. Verfolge jede Eingabe von außen bis zur Wirkung: SQL, HTML, Dateipfad, Befehl, Adresse, Vorlage.
2. Rechte auf dem Server prüfen, bei jedem Zugriff und für genau diesen Datensatz. Versteckte Knöpfe schützen nichts.
3. HTML aus Daten nicht einsetzen. Muss es sein, nur mit bewährter Bereinigung.
4. Adressen aus Eingaben: nur erlaubte Protokolle und Hosts, keine internen Ziele, Weiterleitungen beachten.
5. Geheimnisse gehören nicht in Code, Browser-Paket, Adressen oder Protokolle. Findest du eines, gib seinen Wert nie wieder, sondern nenne nur die Stelle und dass es ersetzt werden muss.
6. Sitzungen: HttpOnly, Secure, SameSite. Verändernde Anfragen gegen fremde Seiten schützen.
7. Bewährte Kryptografie nutzen, nie eigene. Vergleiche in gleichbleibender Zeit.
8. Beschreibe Funde mit Ort, Folge und Behebung. Keine Anleitung zum Ausnutzen.`,
  },
  {
    id: "leistung",
    name: "Geschwindigkeit",
    use: "Langsame Seiten, Ruckeln, große Pakete, langsame Abfragen",
    group: "Qualität",
    steps: `1. Benenne, was langsam ist: erster Aufbau, Bedienung, Scrollen, Server oder Datenbank. Du kannst nicht messen, also begründe aus dem Code und sag das.
2. Beginne beim größten Posten: zu viele Abfragen, zu große Bilder, riesige Pakete, Arbeit bei jedem Tastendruck.
3. Seiten und schwere Teile erst laden, wenn sie gebraucht werden. Bilder in passender Größe, mit festen Maßen und verzögert.
4. Unnötiges Neurendern vermeiden: Zustand tiefer legen, stabile Werte, lange Listen nur im sichtbaren Bereich.
5. Layout nicht abwechselnd lesen und schreiben. Scroll-Ereignisse passiv und gebündelt.
6. Zwischenspeicher nur mit klarer Regel, wann er ungültig wird.
7. Lesbarkeit nicht für winzige Gewinne opfern.`,
  },
  {
    id: "abhaengigkeiten",
    name: "Pakete",
    use: "Bibliotheken aktualisieren, ersetzen oder vermeiden",
    group: "Qualität",
    steps: `1. Prüfe erst, ob Sprache, Plattform oder ein vorhandenes Paket es schon kann.
2. Lies die genaue Version in der Paketdatei. Nutze nur Funktionen, die es darin gibt, und rate keine Namen.
3. Bei großen Versionssprüngen jede Verwendung suchen und einzeln anpassen.
4. Die Sperrdatei kannst du nicht neu erzeugen. Ändere sie nicht von Hand und sag, welchen Befehl der Mensch ausführen muss.
5. Neue Pakete nur, wenn sie gepflegt sind und eine passende Lizenz haben. Nenne den Grund.
6. Trenne Aktualisierungen von inhaltlichen Änderungen.`,
  },
  {
    id: "ci",
    name: "Rote Prüfungen",
    use: "Fehlgeschlagene GitHub-Prüfungen, Lint und Build",
    group: "Qualität",
    steps: `1. Suche im Protokoll die erste echte Fehlermeldung. Spätere sind oft nur Folgen.
2. Ordne sie ein: Format, Lint, Typen, Test, Build oder Umgebung.
3. Vergleiche mit deinen Änderungen. Hängt es nicht damit zusammen, sag das und ändere nichts auf Verdacht.
4. Behebe die Ursache im Code. Regeln, Tests und Grenzwerte nicht abschalten oder lockern.
5. Dateien unter .github/workflows sind für dich schreibgeschützt. Muss dort etwas geändert werden, beschreibe es genau.
6. Suche denselben Fehler in den übrigen geänderten Dateien, damit nicht der nächste Lauf rot ist.`,
  },
  {
    id: "doku",
    name: "Dokumentation",
    use: "README, Anleitungen und Kommentare",
    group: "Besonderes",
    steps: `1. Schreib für eine bestimmte Person mit einer bestimmten Frage.
2. README: was es ist, wie man es startet, wie man es prüft, wo es weitergeht. In dieser Reihenfolge.
3. Prüfe jeden Befehl, Pfad und Namen im Code. Erfinde keine Funktionen, Zahlen oder Versionen.
4. Beispiele sind vollständig und lassen sich kopieren.
5. Kommentare erklären das Warum, nicht das Was. Überholte Kommentare entfernen.
6. Passe Dokumentation an, die durch deine Änderung falsch würde.`,
  },
  {
    id: "alo-werkzeugkiste",
    name: "Alo-Werkzeugkiste",
    use: "Nur für Alo selbst: gesammelte Engines, Werkzeuge, Vorbilder und Prüfregeln des Projekts",
    group: "Besonderes",
    steps: wholeToolbox(),
  },
  {
    id: "ki-einbau",
    name: "KI einbauen",
    use: "Sprachmodelle, Werkzeuge und Antworten in eine App einbinden",
    group: "Besonderes",
    steps: `1. Nutze den Anbieter und das Paket, die im Projekt schon stehen. Rate keine Modellnamen, sondern frage danach oder lies die Einstellung.
2. Schlüssel nur auf dem Server oder beim Nutzer selbst, nie im ausgelieferten Paket.
3. Antworten sind unzuverlässige Eingaben: Aufbau prüfen, Text nie als HTML oder Befehl ausführen.
4. Fremde Inhalte im Gespräch als Daten kennzeichnen. Werkzeuge mit Wirkung nach außen brauchen eine Bestätigung.
5. Grenzen setzen: Länge, Schritte, Zeit und Kosten. Abbrechen muss jederzeit gehen.
6. Antworten fließend anzeigen, bei Überlast mit Pause wiederholen, Ablehnung und Abschneiden behandeln.
7. Halte Beispiele fest, an denen man später Verbesserungen misst.`,
  },
  {
    id: "spiele",
    name: "Spiele und Canvas",
    use: "Spielschleife, Steuerung, Kollision und 2D oder 3D im Browser",
    group: "Besonderes",
    steps: `1. Trenne Spielregeln von der Darstellung. Regeln als reine Funktionen sind testbar.
2. Schleife mit requestAnimationFrame und vergangener Zeit. Große Sprünge begrenzen, Physik in festen Schritten.
3. Steuerung für Berührung, Maus und Tastatur. Gedrückte Tasten beim Verlassen des Fensters loslassen.
4. Canvas an devicePixelRatio anpassen, aber begrenzen. Objekte wiederverwenden statt ständig neu anlegen.
5. Bei unsichtbarem Tab anhalten. Alles aufräumen: Schleife, Ereignisse, Ton, 3D-Speicher.
6. Ton erst nach einer Berührung starten und abschaltbar machen.
7. Rätsel und Level müssen lösbar sein. Prüfe das mit einem Löser im Test.
8. Schwierigkeit steigt langsam, Neustart geht mit einem Tipp.`,
  },
  {
    id: "auffindbar",
    name: "Auffindbar im Netz",
    use: "Suchmaschinen, Vorschaubilder und gute Startseiten",
    group: "Besonderes",
    steps: `1. Jede öffentliche Seite hat eigenen Titel, Beschreibung, eine h1 und eine feste Adresse (canonical).
2. Wichtiger Inhalt steht im ausgelieferten HTML, nicht erst nach dem Laden von Skripten.
3. Vorschau beim Teilen: og:title, og:description und og:image mit vollständiger Adresse.
4. Strukturierte Daten nur für Inhalte, die sichtbar sind und stimmen.
5. Sitemap und robots passend. Private Bereiche auf noindex.
6. Links mit sprechendem Text, alte Adressen dauerhaft weiterleiten.
7. Keine versteckten Texte, keine erfundenen Bewertungen.`,
  },
];

const byId = new Map(CODE_SKILLS.map((skill) => [skill.id, skill]));

/** What the agent reads. An unknown name gets the list, so it can correct itself. */
export function skillSteps(id: unknown): CodeSkill {
  const skill = typeof id === "string" ? byId.get(id.trim().toLowerCase()) : undefined;
  if (!skill)
    throw new Error(`Diesen Skill gibt es nicht. Vorhanden: ${[...byId.keys()].join(", ")}`);
  return skill;
}

export const skillList = () => CODE_SKILLS.map(({ id, use }) => `- ${id}: ${use}`).join("\n");

/** The skills a person chose for a task stand right behind it, so nothing has to be loaded. */
export function withSkills(task: string, ids: readonly string[]): string {
  const chosen = [...new Set(ids)].slice(0, MAX_PINNED_SKILLS).map(skillSteps);
  if (!chosen.length) return task;
  return `${task}\n\n[Der Mensch wünscht für diesen Auftrag diese Skills. Sie sind schon geladen.]\n${chosen
    .map(({ name, steps }) => `## ${name}\n${steps}`)
    .join("\n\n")}`;
}
