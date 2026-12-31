# Mira: Werkzeuge aus dem Chat öffnen

Der vorhandene Schrägstrich in Miras Hauptansicht erhält einen Werkzeug-Eintrag. Mit `/werkzeug` stehen sämtliche 42 regulären Einträge des gemeinsamen Katalogs zur Auswahl. Namen und Suchbegriffe können folgen; bei eindeutigen kurzen Befehlen wie `/pdf` erscheinen passende Werkzeugvorschläge zusätzlich zu den bisherigen Mira-Fähigkeiten.

Die Auswahl öffnet ausschließlich das vorhandene Werkzeug: einen Dialog über der aktuellen Seite, den passenden Arbeitsbereich oder die bestehende Studio-Route. Sie sendet keine Nachricht an einen KI-Anbieter und verändert keine Übungs-, Chat- oder Benutzerdaten. Vor der Aktion gilt die aktuelle Konto-ID mitsamt Sitzungsgeneration. Admin-Werkzeuge sind nicht enthalten. Die eingebettete Mira behält ihre bisherige Befehlsauswahl.

Abnahme: 42 eindeutige Katalog-IDs, Suche anhand Namen und Alias, bestehende Slash-Befehle unverändert, drei echte Öffnungspfade im 390-Pixel-Browser und keine KI-Anfrage.

## Natürliche Befehle und Agent

Mira erkennt ausdrückliche Öffnungsbefehle für alle 42 Katalogziele lokal und erzeugt eine typisierte, ausführbare Werkzeugkarte. Der Agent kann den öffentlichen Katalog mit `list_alo_tools` abrufen und eine Karte mit `propose_action` vorbereiten, ohne persönliche Inhalte zu lesen. Administrationswerkzeuge, unbekannte IDs und Startparameter für Workspace/Studio werden abgewiesen. Nur ein neu manuell abgeschickter, ausdrücklicher Öffnungsbefehl in einem regulären Chat darf direkt navigieren. Agenten-/Modellvorschläge und gespeicherte Karten bleiben dagegen auf Auswahl angewiesen; sie behaupten keine Dateioperation oder gespeicherten Wert. Die eigentliche Bearbeitung innerhalb eines Werkzeugs benötigt passende, begrenzte Aktionen und Eingaben.
