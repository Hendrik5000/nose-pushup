import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const source = readFileSync(
  new URL("../src/components/admin/LeitstelleChatPanel.tsx", import.meta.url),
  "utf8",
);
test("owner activity is clearly distinguished from live connection and revoked access", () => {
  assert.match(source, /Eine Freigabe ist kein\s+Online-Nachweis/);
  assert.match(source, /Letzter bestätigter Beitrag:/);
  assert.match(source, /Noch kein bestätigter Beitrag/);
  assert.match(source, /m.active \? "Freigegeben" : "Entzogen"/);
  assert.match(source, /disabled=\{memberBusy \|\| !!oneTimeCode\}/);
  assert.match(source, /Zugänge aktualisieren/);
});
