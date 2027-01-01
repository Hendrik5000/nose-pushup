# Native Werkzeuge: gemessene Designkorrekturen und Maximalkraft-Rang

Referenz: tatsächlicher isolierter Web-/Android-Vergleich #25, Quellstand ebd1289c, Build 156.
Beide Apps berechneten 70 kg bei 60 kg × 5. Der native Hintergrund, das Werkzeug-Dialoglayout,
die Zahlenfelder, Ergebniskarte und die fehlende Rangkarte waren sichtbar unterschiedlich.

- Werkzeug-Übersicht: vorhandener Bibliotheks-Glow auch in der Werkzeugroute;
  kompakter Status, passende Suchfläche und Kachelgeometrie (nicht vorhandene Funktionen
  bleiben sichtbar markiert und deaktiviert).
- Kleine Werkzeugdialoge: unten angedockter, begrenzter Dialog mit sichtbarem Griff und
  Schließen-Aktion am Smartphone, Dialog in der Mitte ab 640 dp, Studio-Ansicht bleibt
  separat. Systemseitig reduzierte Bewegung wird berücksichtigt.
- Maximalkraft: Eingabe/Auswahl der Übung, responsive Zahlenfelder, Web-Gradient aus
  der Glacier-OKLCH-Formel, Wiederholungsraster und echte Rangberechnung aus der
  unveränderten gemeinsamen Web-Datei strength-rank.ts. Körpergewicht nur explizit
  manuell eingeben; kein Zugriff auf private Gesundheitsdaten, keine Speicherung,
  kein XP/Ranglisten-Eintrag, keine KI-Anfrage. Gespeicherte Lifts, Verlauf, Cloud
  und Gesundheitsdaten-Anbindung weiterhin ausdrücklich offen.
- Abnahme: 320/390/768 dp in Light/Dark, tatsächlicher JSX-Render und Rechen-/Interaktionsfälle
  im lokalen Test; echter neuer Emulatorvergleich erforderlich. Keine allgemeine 1:1-Aussage.
