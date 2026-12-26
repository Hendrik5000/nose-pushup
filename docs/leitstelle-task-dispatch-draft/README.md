# Leitstelle: isolierter Auftrags-Entwurf

Dieser Entwurf ist nicht Teil des laufenden Alo-Servers. Er führt keine Produktionsmigration aus, erstellt keine echten Agentenzugänge und sendet nichts. Die Tests verwenden neu angelegte temporäre SQLite-Dateien und zwei getrennte Verbindungen.

- Der bestätigte Eigentümer gibt einen Auftrag bewusst frei. Eine eindeutige Auftrags-ID gehört pro Eigentümer genau einem Agenten. Gleiche Wiederholung ist idempotent; geänderter Inhalt oder ein anderer Empfänger kollidieren.
- Die atomare Annahme liefert Auftragsinhalt nur beim ersten erfolgreichen Übergang. Wiederholungen und konkurrierende Annahmen dürfen keine zweite Ausführung auslösen.
- Nur der passende Agent mit derselben Annahmekennung kann abschließen. Ein erneuter identischer Ergebnisnachweis ist idempotent; anderslautende Ergebnisse überschreiben nicht.
- Der Eigentümer kann einen noch nicht angenommenen Auftrag bewusst stornieren. Angenommene Aufträge werden nicht automatisch abgebrochen oder neu zugewiesen.
- Ein widerrufener Grant sperrt weitere Agentenoperationen. Annahme ohne Abschluss bleibt sichtbar und muss bewusst untersucht werden; kein stilles Requeueing.
- Vor Integration: vorhandene Studio-Mail-Authentifizierung und Grant-Prüfung serverseitig wiederverwenden, Speicher/Transaktionsverhalten auf der tatsächlichen Laufzeit prüfen, ausdrückliche Freigabe und sichere Statusanzeige bauen. Echte Verbindung erst nach erfolgreichem autorisiertem Handshake. Kein automatischer Zugriff auf andere Geräte, Konten oder private Daten. Kein Freitextfilter ersetzt die nötige Empfänger-/Inhaltsprüfung.

Lokaler Test: `node --test queue.test.mjs`.

- Lesende Auftragsübersicht: Der bereits verifizierte Agent fragt seine individuell freigegebenen Auftrags-IDs und gespeicherten Zustände ab (maximal 50 je Seite, Cursor der letzten sichtbaren ID). Kein Freitext, kein Ergebnis, keine Annahmekennung, kein automatisches Beanspruchen. Widerrufene oder stornierte Aufträge und andere Agenten bleiben verborgen. Diese Ansicht ist eine Momentaufnahme, keine Online- oder Ausführungsbestätigung. Bei neuen Aufträgen kann die Abfrage vom Anfang wiederholt werden; der Cursor ist keine fortlaufende Ereignis-ID. Vor Remote-Integration ist die serverseitige Ableitung der Identität und ein angemessenes Abfragelimit zu prüfen.

- Eigentümerübersicht: zählt gespeicherte Angebote, Annahmen, Abschlüsse und Stornierungen. Offene oder angenommene Aufträge mit widerrufenem Grant werden zusätzlich zur manuellen Prüfung ausgewiesen. Keine Freitexte, Annahmekennungen oder Online-Anzeige; keine automatische Wiederzuweisung. Abgeschlossene Ergebnisse bleiben unverändert.

- Bewusste Ersatzzuweisung: nur der Eigentümer, nur vor Annahme, nur mit bestätigter Freigabe für unveränderten Inhalt, neuen Empfänger und neue Auftrags-ID. Der neue exakte Grant ist Voraussetzung. Ein SQLite-Transaktionsschritt storniert das alte Angebot und legt das neue an; bei Kollision bleibt alles unverändert. Wiederholungen starten nichts erneut. Alte IDs werden nie wiederverwendet; bereits angenommene und erledigte Aufträge bleiben unberührt. Keine automatische Zuweisung und kein externer Versand.
- Die Ersatzverknüpfung (alte und neue Auftrags-ID) wird in derselben Transaktion gespeichert. Ein berechtigter Eigentümer kann sie gezielt lesend abfragen; keine Auftragsinhalte, Ergebnisse oder Annahmekennungen. Exakt wiederholte freigegebene Ersatzzuweisungen werden lediglich bestätigt und lösen keine zweite Ausführung aus. Ein widerrufener Grant verhindert erneute Schreiboperationen; das Eigentümer-Protokoll bleibt nachvollziehbar. Nur lokaler, inaktiver SQLite-Entwurf.
