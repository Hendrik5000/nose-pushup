# Alo Spotlight – lokale Sofortergebnisse

- Zahlen und sichere mathematische Ausdrücke direkt in »Überall suchen« berechnen: z. B. `2 + 3 × 4`, `(2+3)*4`, `0,5 + 2` oder `20% von 150`.
- Einheiten innerhalb ihrer Dimension umrechnen: Länge, Masse, Volumen, Zeitdauer, Fläche, Geschwindigkeit und absolute Celsius-/Fahrenheit-/Kelvin-Temperaturen. Beispiel: `90 min in h`.
- Ergebnisse sind lokal und erscheinen bereits beim Tippen. Kopieren ist eine ausdrückliche Aktion. Gerundete Ergebnisse werden mit »≈« markiert. Nicht unterstützte oder unvollständige Ausdrücke liefern kein vermeintliches Ergebnis; insbesondere keine erfundenen Live-Währungskurse.
- Die bisherigen Suchbefehle bleiben bestehen. Änderungen an persönlichen Inhalten brauchen die jeweilige sichtbare Aktion; die Recherche in privaten Inhalten weiterhin das ausdrückliche Suchen. Der Rechner und der Umrechner speichern nichts und benötigen keinen KI-Anbieter.
- Schnellaktionen öffnen Werkzeuge mit ihrem überprüften Startwert erst nach dem Schließen des Suchdialogs. Kontowechsel verschlucken alte Aktions- und Suchergebnisse; das Metronom wird beim Öffnen nicht gestartet.

Der exportierte, UI-unabhängige Resolver `spotlightAnswer(input)` kann auch von Mira verwendet werden. Die Integration in Mira, systemweite iOS-Suche und Live-Webantworten sind nicht Gegenstand dieses Pakets.

## Abnahme

Reine Resolver-Tests für Syntax, Grenzen, ungültige Ausdrücke, Genauigkeit und Einheiten. Browser-Test für Sofortergebnisse, bewusstes Kopieren, ungültige Eingaben und echtes Metronom mit 112 BPM inklusive Fokus-Rückgabe.
