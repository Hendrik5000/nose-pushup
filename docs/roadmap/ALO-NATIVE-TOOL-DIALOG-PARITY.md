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

## Tool dialog parity: sleep comparison and health colors (actual #37)

Real visual smoke #37 verified that Android and Web calculate the same 30 vs 20 repetitions across three synthetic days each. It exposed a concrete visual discrepancy: the Native sleep tool used the catalogue training hue (blue) rather than the Web health-dialog hue (green), and the Web bars both shrank to the same apparent width. The Native proportional bars were already correct.

- Distinguish catalogue group hue from actual Web tool dialog area hue. The native registry retains the Web catalogue group color; small tools use the existing Web tools.css area color (training 0, health −70, school 60, daily 130, play 90), studio tools keep their group hue. No unrelated theme redesign.
- Both platforms reserve equal-width tracks and equivalent 40% result column for each row, so the 30 and 20 repetition bars are actually proportional. Keep all labels, accessible text, genuine underlying calculation and separate native read/privacy note. Do not copy the Web flex rendering error into Native.
- Add a real browser regression at 320/390/768 verifying the measured 2/3 bar ratio and identical test row snapshot. Re-run actual isolated Android/Web visual proof with the sleep ratio and new unsaved Body measurement pair. Preserve all prior identity, source, no-write, no-provider and image-hash guards.
- Native actual UI/component tests, 18 Python proof guards and Web TS/TSX parse passed locally. Full required CI, actual screenshot comparison and any authorized synchronized Web release remain pending. No claim of full parity.
