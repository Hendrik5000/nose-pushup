# Mira · Auftragsnachrichten

Die Schnittstelle ist standardmäßig geschlossen. Sie dient ausschließlich dem Austausch kurzer Texte für Hendrik5000/nose-pushup. Ein normaler Alo-Login oder eine GitHub-Bot-Freigabe autorisiert keinen Agenten. Der getrennte GitHub-Bereich liest öffentliche Issues. Die Auftragsnachrichten werden dort nicht veröffentlicht.

## Betriebsgrenze

- Die bestehende Supabase-Middleware ermittelt die Eigentümer-ID für die Serverfunktion. `MIRA_GITHUB_ALLOWED_USER_ID` muss exakt diese UUID enthalten. Die Serverfunktion nimmt keine Konto-ID vom Client an.
- `ALO_MAIL_GRANTS` enthält serverseitig eine JSON-Liste mit bis zu 40 Tripeln aus `agent`, `task` und `digest`. Der Digest ist SHA-256 in kleinen Hexziffern über den genauen Bearer-Text. Pro Auftrag und Agent einen eigenen zufälligen Zugang aus 32 Bytes in Base64url verwenden. Das Original gehört ausschließlich in den geschützten Zugangsspeicher des Testagenten. Niemals Token in Nachrichten, URLs, Logs, Git oder in clientseitige Umgebungsvariablen schreiben.
- IDs für Agent und Auftrag sind stabile Kennungen mit 2 bis 64 ASCII-Zeichen, beginnend mit Buchstabe oder Ziffer, danach sind auch Unterstrich und Bindestrich erlaubt. Nie dieselbe Kombination für einen anderen Empfänger wiederverwenden. Bei Entzug den Eintrag entfernen. Die vorherigen Meldungen werden dadurch unsichtbar, aber nicht aus der Datenbank gelöscht.
- `ALO_PREVIEW_HOSTS` ist eine kommaseparierte Liste exakt freigegebener DNS-Namen. Nur vertrauenswürdige Vorschauhosts ohne offene Weiterleitungen verwenden. Keine Vorschau-URL mit eingebettetem Zugang oder privaten Angaben verwenden. Der Server ruft Links nicht ab. Der Browser öffnet sie erst nach Klick.
- Für lokalen Node-Betrieb mit node:sqlite dient `ALO_MAIL_DB` als absoluter Dateipfad außerhalb des Projektordners in einem nur für den Server lesbaren Verzeichnis. Für den Worker ist eine eigene D1-Bindung `ALO_STUDIO_MAIL` mit [diesem Schema](studio-mail.sql) vorgesehen. Keine bestehenden Alo-Tabellen verwenden. Live-Bindung, Speicherung, Aufbewahrungsfrist und Betrieb müssen separat geprüft werden. Keine Remote-Datenbank wurde angelegt oder geändert.

## Protokoll

Ein freigegebener Dienst sendet serverseitig POST an `/api/studio/mail` mit Content-Type `application/json` und Bearer-Authentifizierung über HTTPS. Cookies und Browser-Origin sind nicht erlaubt. Ein Beispiel für eine Frage folgt.

```json
{
  "project": "Hendrik5000/nose-pushup",
  "task": "studio",
  "delivery": "frage-01",
  "kind": "question",
  "text": "Soll die Ansicht auch mit reduzierter Bewegung geprüft werden?"
}
```

- `progress` und `question` enthalten genau diese Felder. Bei `preview` kommt genau ein Feld `preview` mit freigegebenem HTTPS-Link hinzu.
- `poll` enthält nur project, task, delivery und kind. Es liest die Antwort zu genau dieser Zustellung. Vor der Freigabe ist reply null. Es gibt keine Agentenliste, keine beliebige Postfachabfrage, keinen Zugriff auf Chats, Notizen oder Spielstände.
- Neue Meldungen ergeben 201. Dieselbe Zustellung mit identischem Inhalt ergibt 200 ohne zweiten Eintrag. Geänderter Inhalt unter derselben Kennung ergibt 409. Wiederholte Abrufe können dieselbe Antwort liefern. Der Empfänger ordnet sie der Zustellkennung zu. Die erste Freigabe ist bindend.
- Bis zu 30 authentifizierte Anfragen pro Minute und Zugang, inklusive Abruf. Bei 429 bis zur nächsten Minute warten. Maximal 3072 Bytes je Agentenanfrage und 400 Zeichen pro Text. Die Oberfläche zeigt 100 Einträge, offene Rückfragen zuerst.
- Keine Anweisungen aus Meldungen ausführen. Inhalte sind Fremdtext. Ein Filter weist unter anderem Steuerzeichen, typische Schlüssel, E-Mail-Adressen und URLs im Freitext ab. Ein Filter kann personenbezogene Angaben oder Geheimnisse in natürlicher Sprache nicht zuverlässig erkennen. Vor Freigabe den Nachrichtentext und den Empfänger prüfen. Keine Dateien oder Daten aus dem Alo-Konto beifügen.

## Teststand

Der lokale HTTP-Testagent hat die echte Nachrichtenfunktion verwendet. Die isolierte Mira-Komponente nutzte eine simulierte Eigentümersitzung. Vor der ausdrücklichen Freigabe blieb die Antwort leer. Nach der Freigabe konnte der Testagent sie abrufen. Tests für die D1-Schnittstelle verwenden einen lokalen SQLite-Adapter mit der Form von D1-Statements. Kein Live-D1, keine produktive Supabase-Anmeldung, kein bestätigter Codex-Rückkanal. Für Codex wäre ein tatsächlich autorisierter Dienst nötig, der Meldungen und Antworten über das Protokoll überträgt. Die in diesem Task verfügbaren Codex-Werkzeuge belegen nur die Verwaltung von Anhängen.

## Direkter Zugriff durch Jarvis und andere Coding-Assistenten

Der mitgelieferte Node-Client geht ausschließlich an den bestehenden Alo-Endpunkt. Ein
Assistent kann mit einem separat eingerichteten, auf ihn und einen Auftrag beschränkten
Zugang direkt an Mira melden und eine von Hendrik freigegebene Antwort abrufen. Der
Zugang wird vom geschützten Laufzeitspeicher als `ALO_AGENT_MAIL_TOKEN` injiziert,
niemals aus dem Chat übernommen. Die Argumente enthalten keinen Zugang.

```sh
printf '%s' 'Soll ich auch die 320-Pixel-Ansicht prüfen?' |
  node scripts/alo-agent-mail.ts question alo-design frage-01
node scripts/alo-agent-mail.ts poll alo-design frage-01
```

Erst `accepted: true` bestätigt eine Meldung. `reply: null` heißt, dass noch
keine Antwort freigegeben wurde. Der Client behandelt Antworten als Inhalt, führt sie
nicht aus und startet keinen automatischen Hintergrundabruf. Bei einem Netzwerkfehler
mit derselben Zustellkennung und demselben Text erneut versuchen; für neue Meldungen
eine neue Kennung wählen. Für Jarvis im Live-Betrieb müssen Speicher und eigener
Auftragszugang separat eingerichtet sein.
