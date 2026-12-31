# Alo Island – Nexus-Sprachanrufe

Status: Implementiert; sieben lokale Tests inklusive bestehender Audio-Wiedergabetests grün. Vollständige GitHub-CI, Veröffentlichung und reale Zweigeräte-/Tonabnahme offen.

- Nur tatsächlich verbundene Audioanrufe mit vom Browser akzeptierter Remote-Wiedergabe können minimiert werden. Videoanrufe bleiben sichtbar; kein versteckter Kamerabetrieb.
- Das bestehende Audio-Element und die CallSession bleiben montiert. Wenn Wiedergabe beim Minimieren pausiert oder Verbindung/Stream nicht mehr bereit ist, öffnet sich die Anrufansicht wieder, damit die Person Ton und Mikrofon kontrollieren kann.
- Alo Island zeigt echten Sitzungsstatus, Mikrofon und die vorhandene Startzeit, aber keine Kontaktdaten oder Gesprächsinhalte. Ein Tap öffnet dieselbe Sitzung; langes Drücken öffnet das Kontrollzentrum. Seiten ohne Alo Island haben eine erreichbare Ersatzschaltfläche.
- Owner-gebundener Provider beendet Sitzungen beim Kontowechsel; Island liest keine lokalen Aktivitäten oder alten Modi anderer Konten. Kein neuer Backend-Zugriff, keine Änderung an Call-Transport, XP oder Datenbank.
- Ein angenommener Wiedergabestart bedeutet nicht nachgewiesenen hörbaren Ton. Ein echter Anruf muss separat mit zwei Geräten geprüft werden. Der bestehende Mira-Sprachmodus stoppt beim Verbergen/Verlassen und wird nicht künstlich als Hintergrundgespräch angezeigt; Hangout über Text/Code ist noch kein echter Gruppenraum.
