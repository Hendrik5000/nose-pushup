# Neonhain: private Räume v2 (ausschließlich Testvorbereitung)

## Stand und Grenzen

Die frühere Umsetzung aus PR #564 wurde in der Hauptversion ausdrücklich archiviert.
Dort ist aktuell weder die Raumkomponente noch ein aktiver Raum-RPC eingebunden.
Dieser PR ersetzt nicht die alte Archivdatei und verspricht **keinen bereits spielbaren
Online-Modus**. Er stellt eine eigenständige Raumtechnik, ein isoliertes UI-Bauteil und
eine neue Datenbankspezifikation für einen kontrollierten Test bereit.

- Das Spiel bleibt ein netzloses, sandboxed srcDoc-Iframe. Keine Tokens, Raumcodes,
  Konto-IDs, Leases oder Netzwerkzugriffe im Spiel. Der Elternframe übergibt nur
  begrenzte aktuelle Positionen und anonyme Slots.
- Die Datenbank ist für Mitgliedschaft, private Einladung, Kapazität (vier Konten),
  Lease-Gültigkeit, Sichtbarkeit und Veröffentlichungssequenz zuständig. Fahrphysik
  und Einzelspielerstand sind nicht serverautoritativ. Keine gemeinsamen Aufgaben,
  Kollisionen, Inventar, XP oder Wirtschaft. Auch keine Speicherung von Spieldaten
  in der Raumtechnik.
- Raumcodes verwenden 40 zufällige Bits; maximal acht Beitrittsversuche pro Konto
  je Minute. Nur ein aktiver Raum pro Konto. Jeder explizite erneute Beitritt
  rotiert eine Lease, alte Tabs können damit weder weiter schreiben noch schließen.
- Die RPC prüft Auth, Nicht-Gaststatus, aktuelle erwartete Konto-ID, erlaubte
  Felder und die Mitglieds-Lease unabhängig vom Client. Keine direkten Tabellenrechte.
  Der Poll-Takt ist 500 ms, Positionsupdates werden frühestens alle 450 ms
  akzeptiert, Positionen verschwinden nach acht Sekunden ohne neue Position.
  Gäste verlieren die Mitgliedschaft nach 45 Sekunden Inaktivität; Räume laufen
  nach 15 Minuten Leerlauf ab. Die SQL-Bereinigung ist beim nächsten Beitritt bzw.
  Erstellen begrenzt, noch kein Hintergrundjob.
- Der Server-Adapter verwendet das **tatsächlich ausgewählte** `ALO_PUBLIC_BACKEND`,
  nicht einen möglicherweise abweichenden generischen Vite-Wert. Bekannte alte/neue
  Produktionsprojekte, Produktionsbuilds und nicht exakt freigegebene Ursprünge
  werden vor einem Datenbankaufruf abgelehnt.

## Abnahme vor Aktivierung

1. Nur ein separat bestätigtes isoliertes Testprojekt verwenden. Erst nach
   dokumentierter Freigabe und Metadatenprüfung den SQL-Entwurf
   `staging/neonhain-room-v2.sql` dort anwenden. Nicht in die automatische
   Migration kopieren und nicht auf Produktion ausführen.
2. Nur im lokalen Testbetrieb `NEONHAIN_MULTIPLAYER_PREVIEW=true` und
   `NEONHAIN_MULTIPLAYER_STAGING_URL` explizit auf den tatsächlich ausgewählten
   Testursprung setzen. Der Runtime-Adapter muss weiterhin die echte Kontositzung
   verwenden. Im aktuellen Hauptbranch bleibt die Vorschau aus.
3. `NeonhainRoomPanel` nach dem laufenden Autosave-Fix getrennt in die Spielansicht
   integrieren. Der Elternframe stellt einen monotonen `getFrameEpoch` bereit
   (inklusive Neuladen desselben WindowProxy), eine stabile Frame-Referenz und
   eine Besitzer-/Epoch-gebundene authentifizierte Serverfunktion. Das isolierte
   Spiel muss die validierte Pose publizieren und die autoritativen Peer-Snapshots
   rendern. Sobald ein Slot fehlt, seine Darstellung entfernen und bei wieder
   belegtem Slot neu aufbauen. Keine Simulation als Online-Fahrer ausgeben.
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
