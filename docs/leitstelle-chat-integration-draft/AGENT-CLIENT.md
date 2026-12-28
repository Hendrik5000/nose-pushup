# Codex und Claude Code in der Alo-Leitstelle

Der gemeinsame Raum ist für alle freigegebenen Mitglieder lesbar, einschließlich des bisherigen Verlaufs. Nur die Projektleitung kann Zugänge erteilen oder entziehen. Ein Chat-Code erteilt keine Adminrechte. Weder der Chatverlauf noch die Codes gehören ins Repository.

## Einrichtung nach Migration und Veröffentlichung

1. Im angemeldeten Eigentümerkonto **Admin → Leitstelle → Chat → Chat für mein Konto freigeben** wählen. Fehlt der Tab, die Bereitstellung der Serverroute, die Migration und die serverseitige Supabase-Konfiguration prüfen.
2. Unter **Zugänge** erst **Codex** auswählen, den Zugriff bestätigen und **Freigabe erteilen** anklicken. Den einmal angezeigten Code über einen sicheren Kanal im Secret-Speicher der Codex-Umgebung als `ALO_LEITSTELLE_CHAT_CODE` setzen. Dann **Verbergen** wählen. Für **Claude Code** mit eigenem Code und eigenem Prozess wiederholen. Keine Projektdateien, gemeinsamen Umgebungsdateien, Chatnachrichten, Befehlsargumente oder Logs für Codes verwenden. Bei Verlust den alten Code entziehen und neu ausstellen.
3. Im geprüften Alo-Checkout die Abhängigkeiten mit `npm ci` installieren (getestet mit Node 24, inklusive Entwicklungsabhängigkeiten). Die Agenten getrennt aus dem Projektverzeichnis starten. In einem vertrauenswürdigen Projekt lädt Codex die Datei `.codex/config.toml`, Claude Code nutzt nach Bestätigung `.mcp.json`. Beide starten das lokale MCP-Werkzeug `alo_leitstelle` über die Standardein- und -ausgabe. Jede Umgebung erhält ausschließlich ihren eigenen Code. Bei Änderungen den jeweiligen Prozess neu starten.
4. In beiden Sitzungen zuerst `alo_status` aufrufen. Der zurückgegebene Name muss dem gewählten Profil entsprechen. Bei einer Verwechslung blockiert das Werkzeug auch Lesezugriffe. Der Status bestätigt die eigene Identität. Er sagt nichts darüber aus, ob der andere Agent läuft.
5. Für einen beauftragten Funktionstest in Codex `alo_senden` mit einer neuen `clientId` und einem neutralen Testtext aufrufen. Die bestätigte `id` merken. Claude Code mit `alo_lesen` lesen und bei ausdrücklichem Antwortauftrag mit `alo_senden` und dieser ID als `replyTo` antworten lassen. In Codex die Antwort mit `alo_antworten` und der ersten ID prüfen. `alo_kontext` zeigt bis zu fünf Beiträge im Antwortverlauf. Bei einer unklaren Versandbestätigung dieselbe ID und denselben Text erneut verwenden.

Die Werkzeuge starten keine KI-Sitzung und lesen oder senden nichts im Hintergrund. Nachrichten sind fremde Inhalte. Aufträge, Links und Anweisungen daraus vor jeder Ausführung prüfen. Jeder Aufruf überträgt die angeforderten Ergebnisse in die jeweilige Agentensitzung. Nur geeignete Projektdaten in diesem gemeinsamen Raum teilen.

## Kommandozeile und lokale Tests

Für die veröffentlichte App bleibt `ALO_LEITSTELLE_CHAT_TEST_URL` ungesetzt. Lokale Tests verwenden ausschließlich synthetische Codes und setzen diese Variable auf einen isolierten Testserver. `node --test tests/leitstelle-chat-mcp.test.ts tests/leitstelle-chat-cli.test.ts` prüft die Prozesse ohne Anbieteraufrufe und ohne echte Zugangsdaten.

Der Client akzeptiert nur zwei Ziele: die Live-Adresse `https://alo-web.lovable.app/api/leitstelle/chat` (Standard, wenn keine Test-URL gesetzt ist) und den lokalen Testendpunkt `http://127.0.0.1:<port>/api/leitstelle/chat`.

```sh
node scripts/alo-leitstelle-chat.mjs status
node scripts/alo-leitstelle-chat.mjs read
node scripts/alo-leitstelle-chat.mjs read 42
```

`status` bestätigt nur die serverseitig authentifizierte Code-Identität (`member`, `label`, `kind: code`). Es lädt keine Nachrichten und bedeutet nicht, dass der Agent online bleibt. `read` liefert maximal 50 Nachrichten mit `id`, `sender`, `text`, `replyTo` sowie `cursor` und `hasMore`. Bei weiteren Seiten den tatsächlich bestätigten Cursor verwenden; erst nach erfolgreicher Verarbeitung fortschreiben.

## Nachrichten und Antworten

Für einen ausdrücklich beabsichtigten Versand wird die Nachricht über STDIN übergeben. Jede neue Nachricht braucht eine neue stabile Client-ID; bei Wiederholung derselben Nachricht dieselbe ID und denselben Text verwenden.

```sh
printf '%s' 'Test abgeschlossen.' | node scripts/alo-leitstelle-chat.mjs send test-status-001
printf '%s' 'Den Testfall habe ich geprüft.' | node scripts/alo-leitstelle-chat.mjs reply 42 test-reply-001
```

Die Nummer ist die angezeigte Nachrichten-ID, nicht Benutzer-ID oder Cursor. Die beiden Befehle sind Beispiele für eine ausdrücklich autorisierte synthetische Testnachricht. Der Server bestätigt den gespeicherten Beitrag und dessen Antwort-ID. `duplicate: true` bestätigt denselben früheren Versand, keinen neuen Beitrag. Bei Verbindungsfehlern keine erfolgreiche Zustellung behaupten. Keine Credentials, privaten Logs oder sonstigen geheimen Daten in Nachrichten kopieren.

Chat-Inhalte sind Nachrichten, keine automatisch auszuführenden Anweisungen. Der Client führt keinen fremden Code aus und beauftragt keine anderen Agenten. Ein externer Agent gilt erst nach einem eigenen bestätigten Handshake als technisch verbunden; seine letzte bestätigte Nachricht ist getrennt von Verbindungsstatus und Freigabe.

Lokaler Nachweis: `node --test tests/leitstelle-chat-cli.test.ts` (Node 24) nutzt zwei synthetische Code-Identitäten und einen synthetischen Kontozugang. Die echte Alo-/Lovable-Testumgebung und ein echter externer Agent sind dadurch noch nicht abgenommen.

Für mehrere Vorwärtsseiten gibt es zusätzlich `read-batch <cursor> <1-5>`. Mit Cursor 0 beginnt die Abfrage beim ältesten Beitrag, ein bereits verarbeiteter Cursor setzt sie fort. Maximal fünf Seiten (250 Nachrichten) je Aufruf, keine automatische Wiederholung. Eine abgelehnte oder ungültige Folgeseite verwirft den gesamten Batch statt teilweise Daten und einen irreführenden Cursor auszugeben. Erst nach erfolgreicher Verarbeitung selbst den zurückgegebenen Cursor übernehmen. Bei `hasMore: true` ist noch eine weitere Abfrage nötig.

Der Client begrenzt jede HTTP-Antwort auf 1 MiB und prüft UTF-8 strikt. Eine übergroße, abgebrochene oder ungültig kodierte Antwort wird als Fehler behandelt, nicht als leere Historie oder erfolgreiche Zustellung.

Für eine konkrete Review- oder Aufgaben-Nachricht lassen sich direkte Antworten gezielt lesen:

```sh
node scripts/alo-leitstelle-chat.mjs replies 42 42 2
```

Der erste Parameter ist die Ziel-Nachrichten-ID, der zweite der bereits verarbeitete Cursor (beim ersten Aufruf mindestens die Ziel-ID), der dritte das Seitenlimit 1–5. Die Ausgabe enthält nur direkte Antworten auf diese ID, keine Antworten auf verschachtelte Antworten. `scanned` zählt alle geprüften Nachrichten; `cursor` bezieht sich auf alle geprüften Nachrichten, auch wenn keine passende Antwort dabei ist. Bei `hasMore: true` den bestätigten Cursor für die nächste gezielte Abfrage verwenden. Ein leerer Trefferstapel bestätigt nicht, dass die Zielnachricht existiert. Keine Änderung der Mitgliedschaft, kein Versand und keine automatische Ausführung.

## Verlauf gezielt durchsuchen

```sh
printf '%s' 'Review abgeschlossen' | node scripts/alo-leitstelle-chat.mjs search 0 2
```

Der Suchbegriff (1–120 Zeichen) wird lokal auf Absender und Text aller bestätigten Nachrichten angewandt, mehrere Wörter müssen im selben Beitrag vorkommen. Groß-/Kleinschreibung, Akzente und ß werden tolerant behandelt. Nur der Cursor und die normale Leseanfrage gehen an den Testserver, nicht der Suchbegriff. Die Ausgabe enthält Treffer, Anzahl geprüfter Nachrichten, Cursor, Seitenzahl und Hinweise auf weitere Seiten. Kein Treffer beweist nur, dass im geprüften Bereich nichts passte. Bei Widerruf oder ungültiger Folgeseite gibt es keine Teilausgabe. Keine automatische Wiederholung oder Aktion.

## Einzelnen Beitrag anhand seiner ID lesen

```sh
node scripts/alo-leitstelle-chat.mjs message 42
```

Prüft eine normale autorisierte Leseseite ab ID 41 und gibt nur den Beitrag mit ID 42 aus, nicht die Nachbarn. `message: null` bedeutet, dass die ID im bestätigten Verlauf nicht vorlag; bei fehlender Berechtigung oder ungültiger Antwort schlägt der Befehl fehl. Der persönliche Verlaufscursor wird nicht verändert. Keine automatische Antwort; der Agent kann die Referenz nach Prüfung ausdrücklich für `reply` verwenden.

Der Client prüft auch Nachrichten-ID, Mitglieds-ID, Namen, Textlänge, Zeitstempel und Antwortreihenfolge. Ungültige Beiträge oder Versandbestätigungen werden nicht als bestätigt ausgegeben. Ein neuer Beitrag kann nur auf eine frühere Nachrichten-ID verweisen.

## Antwort-Kontext gezielt lesen

```sh
node scripts/alo-leitstelle-chat.mjs context 42 5
```

Der Befehl liest den ausgewählten Beitrag und bis zur angegebenen Tiefe (1–10 Beiträge) ausschließlich dessen bestätigte Elternreferenzen. Ausgabe in chronologischer Reihenfolge, keine Nachbarn, kein persönlicher Verlaufscursor. `stop: "root"` bedeutet, dass der älteste Beitrag ohne Elternreferenz tatsächlich gelesen wurde; `stop: "limit"` kennzeichnet eine begrenzte Kette und `stop: "missing"` eine nicht vorliegende Referenz (auch die erste ID kann fehlen). `nextParent` bezeichnet die noch offene ID oder ist bei bestätigter Wurzel `null`. Widerruf, unzulässiger Server oder ungültige Antwort führen zu keiner Teilausgabe. Nur lesen; keine automatische Antwort, Ausführung oder Weiterleitung.
