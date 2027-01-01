# Mira: tatsächliche Arbeit in Studios

Die vorhandenen Studio-Daten werden über eine begrenzte, konto- und sitzungsgebundene Schnittstelle verwendet. Unterstützt sind zunächst Textvorlagen, Sharebox, Reise-Notizen und die strukturierten Formate für Rezepte und Spielabend. Listen geben nur IDs, Titel und Versionen zurück; gezielte Inhalte erfordern eine Lesefreigabe. Erstellung und Bearbeitung erfordern eine getrennte Schreibfreigabe. Ein Text-Eintrag kann nur eindeutig per Titel und mit seiner aktuellen Version bearbeitet werden. Bestehende Dateien/Tags bleiben unangetastet; keine Dateiinhalte werden automatisch gelesen oder weitergegeben. Unbekannte/Admin-Werkzeuge, Löschungen, beliebige Pfade und unzulässige Eingaben werden abgewiesen.

Beispiel für einen ausdrücklichen lokalen Chat-Befehl: `Erstelle Vorlage: Merken | Schreibe in drei Sätzen`; `Bearbeite Vorlage: Merken | Neuer Text`. Ein tatsächlicher Speicherbeleg folgt erst nach geprüftem Abschluss. Es wird keine KI oder neue Datenbank benötigt. Die Studio-UI verwendet exakt dieselben gespeicherten Einträge.

Weitere Adapter werden einzeln aus vorhandenen Funktionen entwickelt; die Dateivorschau und interaktiven Spiele gelten nicht allein durch Navigation als bearbeitet.
