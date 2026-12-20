# Neonhain Mod-Pakete · N095

`parseNeonhainModPackage(json)` in [src/lib/neonhain-mod-package.ts](../src/lib/neonhain-mod-package.ts) prüft maximal **1.024 UTF-8-Bytes** einschließlich Leerraum. Die Funktion gibt ein unveränderliches Objekt zurück oder wirft einen Fehler für das gesamte Paket.

```json
{
  "version": 1,
  "palette": "hafenkante",
  "signText": "Café am Kai",
  "layoutPreset": "track"
}
```

Pflicht sind die Versionszahl als Literal `1` und mindestens eines der drei folgenden Felder. Die Schreibweise ist exakt einzuhalten.

- `palette` wählt `funkwerk`, `hafenkante`, `lindenring` oder `kupferviertel`.
- `signText` enthält 1 bis 32 Zeichen. Erlaubt sind Wörter aus A–Z, a–z, ÄÖÜäöüßẞÉé und Ziffern 0–9. Zwischen Wörtern steht jeweils ein Leerzeichen, ein Bindestrich oder ein kaufmännisches Und mit je einem Leerzeichen davor und danach.
- `layoutPreset` wählt `track` (Lenkfeld) oder `buttons` (Pfeiltasten).

Unbekannte oder doppelte Schlüssel, verschachtelte Daten, Markup und externe Verweise sind ungültig. Der Parser verarbeitet ausschließlich Text im Speicher. Dateiauswahl, Import und Anwendung im Spiel bleiben offen.
