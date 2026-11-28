successfully downloaded text file (SHA: 068fe4b67f607786530597c3640bd37f10378535)import assert from "node:assert/strict";
import test from "node:test";
import {
  formatMiraPointerActivityLabel,
  formatMiraWebActivityLabel,
} from "../src/lib/mira-activity-log.ts";

test("formatiert Web-Aktivitaeten kompakt und sicher", () => {
  const label = formatMiraWebActivityLabel(3, "https://example.com/seite");
  assert.equal(label, "Web-Abfrage: https://example.com/seite (3 Schritte)");
  assert.equal(
    formatMiraWebActivityLabel(0, null),
    "Web-Abfrage:  (0 Schritte)".replace("  ", " "),
  );
  assert.equal(
    formatMiraWebActivityLabel(1, "javascript:alert(1)"),
    "Web-Abfrage:  (1 Schritte)".replace("  ", " "),
  );
});

test("formatiert Zeiger-Bedienung aus den Schritten", () => {
  const label = formatMiraPointerActivityLabel(["Startseite geöffnet", "Training geöffnet"]);
  assert.equal(label, "Bedienung: Startseite geöffnet; Training geöffnet");
  const long = formatMiraPointerActivityLabel(["x".repeat(200)]);
  assert.equal(long.length, 120);
  assert.equal(formatMiraPointerActivityLabel([42, null]), "Bedienung: ");
});
