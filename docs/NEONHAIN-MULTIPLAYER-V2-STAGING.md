# Neonhain: private Räume v2 (ausschließlich Testvorbereitung)

## Stand und Grenzen

Die frühere Umsetzung aus PR #564 wurde in der Hauptversion ausdrücklich archiviert.
Dort ist aktuell weder die Raumkomponente noch ein aktiver Raum-RPC eingebunden.
Dieser PR ersetzt nicht die alte Archivdatei und verspricht **keinen bereits live
spielbaren Online-Modus**. Er verbindet die neue Raumtechnik mit dem tatsächlichen
Neonhain-Spiel im explizit isolierten Entwicklungsmodus. Im Produktionsbuild
bleiben die Raumsteuerung und RPC abgeschaltet. Die Datenbankspezifikation wird
nicht automatisch ausgeführt.

- Das Spiel bleibt ein netzloses, sandboxed srcDoc-Iframe. Keine Tokens, Raumcodes,
  Konto-IDs, Leases oder Netzwerkzugriffe im Spiel. Der Elternframe übergibt nur
  begrenzte aktuelle Positionen, anonyme Slots und einen zufälligen, rein lokalen
  Frame-Kanal zur Abweisung alter Nachrichten nach einem Reload. Dieser Kanal
  berechtigt zu keinerlei Datenbankzugriff.
- Die Datenbank ist für Mitgliedschaft, private Einladung, Kapazität (vier Konten),
  Lease-Gültigkeit, Sichtbarkeit und Veröffentlichungssequenz zuständig. Fahrphysik
  und Einzelspielerstand sind nicht serverautoritativ. Keine gemeinsamen Aufgaben,
  Kollisionen, Inventar, XP oder Wirtschaft. Auch keine Speicherung von Spieldaten
  in der Raumtechnik.
- Raumcodes verwenden 40 zufällige Bits; maximal acht Erstellungs-/Beitrittsversuche pro Konto
  je Minute. Nur ein aktiver Raum pro Konto. Jeder explizite erneute Beitritt
  rotiert eine Lease, alte Tabs können damit weder weiter schreiben noch schließen.
- Die RPC prüft Auth, Nicht-Gaststatus, aktuelle erwartete Konto-ID, erlaubte
  Felder und die Mitglieds-Lease unabhängig vom Client. Keine direkten Tabellenrechte.
  Ein DB-Admission-Gate je Konto erlaubt höchstens einen Sync alle 450 ms;
  abgelehnte Polls erhalten einen Retry-Hinweis vor jedem Raum-Lock oder Peer-Read.
  Posenschreibungen werden nach erneutem Zeitvergleich am Raum-Lock begrenzt.
  Der Client pollt frühestens nach 500 ms seit dem vorigen Request. Die Uhr stammt
  ausschließlich aus der DB; Positionen werden auf 0,001 m und Winkel auf 0,000001 rad
  kanonisiert und auf gültige Grenzen geklemmt. Positionen verschwinden nach acht
  Sekunden ohne neue Position. Nach 45 Sekunden Host-Inaktivität wird der Raum
  beim nächsten erlaubten Zugriff geschlossen; Gäste können den Host nicht
  künstlich am Leben halten. Ein inaktiver Gast verliert seine Lease ebenfalls
  nach 45 Sekunden. Räume laufen spätestens nach 15 Minuten Leerlauf ab.
  Die SQL-Bereinigung ist begrenzt, noch kein Hintergrundjob.
- Voraussetzung ist der verifizierte bidirektionale Alo-Block-Guard
  `public.alo_blocked(uuid,uuid)`. Ein Konflikt verhindert den Beitritt. Blockiert
  Host oder Gast einander, endet die Mitgliedschaft des Gastes; bestehende
  blockierte Gastpaare sehen sich gegenseitig nicht. Die RPC verrät keine
  blockierenden Konten und keine fremden Leases.
- Der Server-Adapter verwendet das **tatsächlich ausgewählte** `ALO_PUBLIC_BACKEND`,
  nicht einen möglicherweise abweichenden generischen Vite-Wert. Bekannte alte/neue
  Produktionsprojekte, Produktionsbuilds und nicht exakt freigegebene Ursprünge
  werden vor einem Datenbankaufruf abgelehnt.

## Abnahme vor Aktivierung

1. Nur ein separat bestätigtes isoliertes Testprojekt verwenden. Erst nach
   dokumentierter Freigabe und Metadatenprüfung den SQL-Entwurf
   `staging/neonhain-room-v2.sql` dort anwenden. Nicht in die automatische
   Migration kopieren und nicht auf Produktion ausführen.
2. Nur im lokalen Testbetrieb die serverseitigen Variablen
   `NEONHAIN_MULTIPLAYER_PREVIEW=true` und `NEONHAIN_MULTIPLAYER_STAGING_URL`
   sowie die entsprechenden Client-Werte `VITE_NEONHAIN_MULTIPLAYER_PREVIEW=true`
   und `VITE_NEONHAIN_MULTIPLAYER_STAGING_URL` explizit auf den tatsächlich
   ausgewählten Testursprung setzen. Der Runtime-Adapter muss weiterhin die echte
   Kontositzung verwenden. Im Hauptbranch und in Produktionsbuilds bleibt die Vorschau aus.
3. Die Spielintegration nutzt einen dauerhaft montierten Raumcontroller mit
   Menü-Portal, eine Besitzer-/Epoch-gebundene authentifizierte Serverfunktion
   und einen monotonen Frame-Epoch inklusive Neuladen desselben WindowProxy.
   Nur die laufende Fahrt oder Fußbewegung auf normalem Bodenniveau wird
   mitgeteilt. Keine Positionsfreigabe in Menüs, im Hintergrund, Flug, Boot,
   Fahrrad, Hoch-/Innenbereichen. Echte Peer-Snapshots werden als farblich
   markierte Kaito-Fahrzeuge und Fußgänger im Welt-/Minimap-Renderer dargestellt;
   keine NPC-Einfügung, Kollision, Belohnung oder Änderung am Save-System.
   Sobald ein Slot fehlt oder seine Pose abläuft, verschwindet er.
   Das Staging-Panel zeigt die eingeschränkte Funktion ausdrücklich an.
4. Zwei separate Browserprofile mit zwei regulären synthetischen Konten: A erstellt,
   B tritt ein, beide sehen die tatsächlich gemessene Bewegung des anderen. Fahrer
   und Fußgänger, Reload, Pause, Reconnect, Hintergrund, Gastblock, falscher Code,
   voller Raum, Kontowechsel, Host schließt, B verliert sofort Zugriff, Einzelspiel
   und Autosave unverändert. Ohne echte visuelle Zwei-Geräte-Abnahme keine
   Fertigmeldung. Automatisierte PGlite-Tests sprechen die echte isolierte SQL-RPC
   mit zwei getrennten synthetischen Auth-Kontexten an, nicht die Lovable-Produktion.
5. Erst nach dieser isolierten Abnahme kann ein eigener geprüfter
   Produktionsmigrations-/Aktivierungs-PR vorbereitet und separat freigegeben werden.
   Vorher kein Produktionsschalter, keine Änderungen an echten Spielständen.

## Automatisierte Abnahme (noch zu prüfen)

- `tests/neonhain-room-v2-db.test.ts`: tatsächliche isolierte SQL-RPC mit synthetischen Konten, Blockierungen, Host-Ausfall, RLS und direktem Admission-Bypass-Test.
- `tests/neonhain-room-v2-link.test.ts`: Kontowechsel, Retry, Frame-Herkunft, Reload-Epoch und alter Frame-Kanal.
- `tests/neonhain-room-native.test.ts`: die tatsächliche Spiel-Rendererfunktion wird aus dem eingebetteten HTML getestet.
- `tests/browser/neonhain-room-v2.spec.ts`: zwei isolierte Chromium/WebGL-Frames mit der tatsächlichen Spielphysik und PGlite-RPC. Diese Test-Fixture routet nur lokale synthetische Daten; sie ist keine Produktionsfreigabe und kein realer Netzwerk-/Gerätetest.
