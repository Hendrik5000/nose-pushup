import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("task-detail return closes and focuses only the originating row", () => {
  const source = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  const label = source.indexOf("Zurück zur Aufgabenliste");
  assert.ok(label >= 0);
  const start = source.lastIndexOf("<button", label);
  const end = source.indexOf("</button>", label);
  assert.ok(start >= 0 && end > label);
  const button = source.slice(start, end);
  assert.match(button, /type="button"/);
  assert.match(button, /event\.currentTarget\.closest\("details"\)/);
  assert.match(button, /details\?\.querySelector\("summary"\)/);
  assert.match(button, /details\.open = false/);
  assert.match(button, /summary\.focus\(/);
  assert.doesNotMatch(
    button,
    /putAlo|removeAlo|setTimeBudget|setCompletionFilter|setDependencyTarget/,
  );
});
