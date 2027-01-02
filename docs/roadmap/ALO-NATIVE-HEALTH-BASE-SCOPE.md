# Native Health Connect – einzelne Grundwerte auswählen

Wie bei den vier zusätzlichen lokalen Gesundheitswerten beginnt der Grundimport nun mit einer leeren, expliziten Lesewahl (Schritte, aktive Energie, Schlaf). Android fragt ausschließlich die ausgewählten Rechte ab; die native Aggregation liest ausschließlich gewährte ausgewählte Metriken. Keine automatische Abfrage beim Öffnen, kein Hintergrundtracking. Fehlende/teilweise freigegebene Werte werden nicht erfunden.

Die lokale Vorschau ist getrennt von der ausdrücklichen Auswahl „Im Alo-Konto speichern“. Nur ausgewählte Vorschauwerte werden per bestehendem sparsamem Upsert geschrieben, ohne andere Messwerte zu überschreiben. Owner/Epoch/Tag werden vor und nach asynchronen Schritten, insbesondere nach der Session-Abfrage, geprüft. Die vier zusätzlichen Messwerte bleiben wie bisher lokal.

Lokale synthetische Tests: einzelne/teilweise/abgelehnte Rechte, ungebetene oder ungültige Werte, fehlender Messwert, Datums-/Owner-Wechsel sowie sparsame explizite Speicherung. Die isolierte Emulator-App verweigert echte Health-Connect-Abfragen weiterhin. Erforderliche CI und tatsächlicher S24-Ultra-Test mit freiwilligen Berechtigungen bleiben getrennt. Keine Migration und keine echten Gesundheitsdaten im Test.
