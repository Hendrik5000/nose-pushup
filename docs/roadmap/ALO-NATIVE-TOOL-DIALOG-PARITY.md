# Native Werkzeugdialoge: tatsächlicher Bildvergleich #34

Im verifizierten Charaktervergleich #34 standen die sechs Symbole wieder an
ihren richtigen Stellen, aber die vereinfachten Native-Glyphen unterschieden
sich von den Web-Lucide-Symbolen. Der native Dialog reichte auch weiter nach
oben als der Web-Bottom-Sheet. Die Überschriften-/Untertitelabstände und die
große Mindestwert-Zeile unterschieden sich sichtbar.

Die sechs Radar-Glyphen verwenden jetzt die **originalen** Web-Lucide-Pfade
und Kreise aus dem bereits im Web-Projekt gesperrten Paket lucide-react
0.575.0. Jeder Pfad bleibt unabhängig in seinem tatsächlichen SVG-Viewport,
die einzelnen Gruppen liegen auf den vorhandenen sechs Positionen; keine
nested SVGs. Die exakten ISC/MIT-Lizenzhinweise liegen mit im Repository und
werden im tatsächlichen Android-APK/AAB als Asset mitgeprüft. Keine neue
Laufzeitabhängigkeit. Fehlende Quellen bleiben grau und der Mindestwert ist
weiterhin sichtbar in der separaten Quellenwarnung sowie im barrierefreien
Stufenlabel; keine eingefügten Werte oder Rewards.

Kleine Werkzeugdialoge messen die wirklich verfügbare SafeArea-/Keyboard-
Layout-Höhe, übernehmen das Web-Limit von 92 % und lassen die bestehende
32-dp-Grenze bestehen. Der Web-Header übernimmt 20/25-dp Titel, 14/21-dp
Untertitel und 2-dp Abstand. Studio-Vollbild bleibt unverändert. Dies ist
keine Behauptung, Android-Systemleisten oder plattformeigene Schriften seien
identisch mit Chromium unter Linux.

Lokale echte JSX-Tests bei 320/390/768 dp, Hell/Dunkel und großer Schrift
prüfen die 19 tatsächlichen Web-Pfade, fünf kleinen Kreise, sechs
verschiedenen Positionen, zugänglichen Mindestwert und die Dialoghöhen.
Exakte Paketlizenzprüfung und neuer tatsächlicher Vergleich folgen nach
vollständiger CI. Keine Nutzer-/Datenbankänderung und keine Anbieteraufrufe.
