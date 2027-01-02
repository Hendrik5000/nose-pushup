# Körpermaß: Fokus beenden und Vergleich wiederholen

Der isolierte AOSP-Lauf #38 endete beim Messen eines synthetischen 82-cm-Entwurfs ohne Speichern. Der diagnostische Screenshot zeigt den eingegebenen Wert und den aktivierten Speichern-Button; die erste Auswahlzeile lag außerhalb des verschobenen Scrollbereichs, der Eingabecursor blieb sichtbar und UiAutomator meldete wiederholt „could not get idle state“. Der vollständige Android/Web-Bildvergleich ist ausdrücklich nicht bestanden.

- Normales Android-Tastaturverhalten: Fertig/Enter beendet den Eingabefokus, speichert aber **keinen** Körperwert. Der Speichern-Button bleibt getrennt.
- Die Prüfung nimmt nach dieser echten Eingabeaktion bei Bedarf den oberen Teil desselben sichtbaren Modals wieder in den Blick. Vor Aufnahme müssen weiterhin 82 cm, aktivierter Speichern-Button und ausgewählter Bauch gemeinsam beobachtet werden. Schließen und erneutes Öffnen ohne Speicherung müssen den ursprünglichen Wert bestätigen.
- Die temporäre XML-Hierarchie des isolierten CI-Emulators wird vor jedem neuen Dump entfernt. Fehlgeschlagene oder leere Dumps können niemals eine alte UI-Hierarchie als neuen Nachweis verwenden.
- Keine Produktionsdaten/Migration, keine neuen Berechtigungen oder Anbieteraufrufe. Lokal geprüfte UI-Props und persistenzfreie Fertig-Aktion; echte Wiederholung erst nach grüner CI.
