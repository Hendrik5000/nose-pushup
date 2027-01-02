# Native Visual Smoke: Startdiagnose

Der echte Vergleich #33 hat die Herkunft, Prüfsummen, Offline-Isolation und
Installation der x86-APK erfolgreich bestätigt. Der erste erwartete Menüpunkt
war aber nicht sichtbar; der Lauf brach vor den eigentlichen UI-Paaren ab.
Der alte Screenshot-Diagnoseblock begann erst nach dem Menü und konnte
diesen Startfehler nicht erklären. Ob App-Absturz oder Startzustand war daher
nicht belegt.

Beim nächsten regulären Vergleich werden vier Startphasen bei einem Fehler
diagnostiziert. Es bleiben der ursprüngliche Fehler, alle Abbruchkriterien
und die Beschränkung auf den zuvor verifizierten einzigen, frischen,
offline geschalteten CI-Emulator. Keine Wiederinstallation, kein automatischer
Neustart. Die getrennte Fehlerdatei enthält nur Phase, bekannte
Anwendungs-/System-/Launcher-Sichtbarkeit und begrenzte, redigierte
AndroidRuntime-Ausnahmezeilen des isolierten Pakets. Ein Bild wird nur bei
bekannten isolierten Systemoberflächen aufgenommen. Keine Roh-XMLs, fremden
App-Inhalte, echten Nutzerdaten oder Erfolgsbehauptung. Als Folge kann ein
erneuter tatsächlicher Beleg einen konkreten Laufzeitfehler eingrenzen.
