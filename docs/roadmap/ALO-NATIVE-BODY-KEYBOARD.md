# Native Körpermaße – Android-Tastaturfokus nach #40

Der tatsächliche Emulator-Vergleich #40 scheiterte erneut vor der Körpermaßaufnahme: trotz Done- und Back-Ereignissen lieferte UiAutomator keine frische, ruhige Hierarchie. Whiteboard und Web-Fotos wurden nicht abgenommen. #39 hatte 82 cm bereits tatsächlich ohne Speicherung erfolgreich geprüft. Die Android-Tastatur kann sich bei einer Dezimaltastatur schließen, ohne dass der EditText seinen Fokus verliert.

Der aktuelle Körpermaßdialog erfasst nur seinen eigenen, kontogebundenen Feldfokus. Done beendet den Fokus ausdrücklich; keyboardDidHide entfernt ausschließlich den noch aktiven Fokus desselben Felds. Beide Wege verändern weder Entwurf noch Messwerte noch lösen sie Speichern aus. Lokale UI-/Owner-/Fokustests einschließlich leerem Speicher, unverändertem 80,5-cm-Entwurf und einmaliger Done-Aktion grün.

Die Opt-in-Visual-Bildabnahme verlangt unverändert echte frische UiAutomator-Hierarchie und echte Belege, keine Screenshot-Ersatzabnahme. Lediglich der deutlich benannte synthetische Fehler-Screenshot darf nach sämtlichen Isolations-/Offline-/Paketpfadprüfungen anhand genau eines tatsächlich fokussierten Emulator-App-Fensters erfasst werden, selbst wenn UiAutomator nicht idle wird. 21 reine Python-Guards grün. Neue echte Aufnahme nach grüner CI zwingend.
