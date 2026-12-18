# Lokale Entwicklung

Mit Node 22 im Repository-Stamm `npm ci` und danach `npm run dev` ausführen.
Die versionierten Projektwerte sind öffentlich. Lokale Überschreibungen gehören in `.env.local`.
VITE-Variablen sind im Browser sichtbar. Servergeheimnisse ausschließlich beim Hosting-Anbieter hinterlegen.

## Wohin mit einer Änderung?

- [Mira](../../src/apps/mira/) enthält Titelbildung und Kopierlogik. [Training](../../src/apps/training/) enthält die Kalendertage.
- [Navigation](../../src/platform/navigation/) kapselt den Schutz gegen verspätete Browserantworten.
- Neue App-Logik unter `src/apps/<bereich>` ablegen. Gemeinsame Funktionen unter `src/platform/<bereich>` halten und ohne Abhängigkeit von einzelnen Apps testen.
- Bestehende Komponenten und Bibliotheken bei fachlichen Änderungen schrittweise zuordnen. TanStack-Routen bleiben in `src/routes`. Den generierten Routenbaum nicht von Hand bearbeiten.

## Prüfen

Tests spiegeln den Pfad unter src, etwa [Training](../../tests/apps/training/).
Mit `npx tsx --test tests/apps/training/*.test.ts` gezielt prüfen.
Vor einem Pull Request `npm test`, `npm run lint`, `npx tsc --noEmit` und `npm run build` ausführen.
Die vollständige Testsuite erfasst auch ältere Tests direkt unter tests.
