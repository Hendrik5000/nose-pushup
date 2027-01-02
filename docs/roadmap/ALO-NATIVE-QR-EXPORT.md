# Native QR-Studio: PNG-Export

Die auf dem Gerät erzeugte QR-Matrix wird ohne Neuberechnung als validiertes Schwarz-Weiß-Raster an das native Android-Dokumentmodul übergeben. Dasselbe Raster wie die SVG-Anzeige und die 512×512-Web-Ausgabe, inklusive Ruhezone. Native Auswahl des Speicherziels ausschließlich nach „Als PNG speichern“; der Export läuft erst nach der ausdrücklichen Dateiwahl. Keine zusätzlichen Berechtigungen, keine automatischen Uploads, keine Vorschau mit Nutzerdaten in CI.

Ein kontogebundener Export-Token verhindert doppelte Aktionen und veraltete Erfolgsmeldungen. Abbruch, falsche Quittung, fehlende Berechtigung und veraltete Sitzung werden getrennt behandelt. Der isolierte Offline-Emulator verwendet weiter ein verweigerndes Dokumentmodul; echte PNG-Datei auf Android separat abnehmen. Bildimport/Barcode-Lesen bleibt offen.
