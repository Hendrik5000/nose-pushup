# Native Mira Prompt-Regal (WT, Teilfunktion)

Native Route: Werkzeuge → Mira Prompt-Regal. Aus dem vorhandenen Web-Notebook übernommen:
Titel, mehrzeiliger Prompt, neue Vorlage, Bearbeiten, Speichern, Verwerfen, Löschen mit
Rückgängig und explizite Übergabe in den Mira-Entwurf. Bestehender Mira-Text wird ergänzt,
niemals automatisch ersetzt oder gesendet. Eine aktive Anfrage, ein Konto-/Werkzeugwechsel
oder ein zu langer Entwurf verhindert die Übergabe. Die Vorlage enthält keine automatischen
Provideraufrufe und verbraucht dadurch keine Credits.

Die Android-Vorlagen sind bewusst gerätelokal, kontogetrennt und begrenzt: 25 kurze Vorlagen,
2.000 Zeichen pro Prompt und insgesamt höchstens 10.000 serialisierte Zeichen. Das Web-Regal
unterstützt längere Texte, Undo für Entwürfe und andere lokale Speichergrenzen; es gibt noch
keine geräteübergreifende Synchronisierung oder direkte Bearbeitung durch Mira. Daher bleibt
der Katalogstatus **Teilfunktion**, bis diese Punkte und der echte UI-Vergleich erfüllt sind.

Die native Speicherung verwendet SecureStore, eine gemeinsame Warteschlange je Konto,
Versionsprüfung bei Bearbeitung/Löschung, validierte Grenzen und eine aktive Route-/Kontolease
vor und nach dem Lesen/Schreiben. Unlesbare gespeicherte Daten werden nicht überschrieben.
Handoff über die echte native Mira-Eingabe, nicht über einen WebView oder eine künstliche
Antwort. Keine neue Datenbankmigration, keine neue Berechtigung und kein externer Dienst.

Prüfungen: synthetische Speicher- und Lease-Tests, echte gerenderte JSX-Interaktionen mit
synthetischem Speicher und tatsächlichem ToolButton; der neue Test ist in der normalen
Android-Prüfung eingebunden. APK/AAB, Emulator und reale visuelle Web-Parität bleiben
getrennte Abnahmeschritte.
