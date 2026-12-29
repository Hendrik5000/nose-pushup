import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { ACCOUNT_EXPORT_TABLES, type AccountDataExport } from "../src/lib/account-data-export.ts";
import {
  accountExportFeedback,
  createAccountExportGate,
} from "../src/lib/account-export-feedback.ts";

test("coverage counts only returned areas; absent profile or failed area remains partial", () => {
  const count = ACCOUNT_EXPORT_TABLES.length;
  const complete: AccountDataExport = {
    kind: "alo-account-data-export",
    accountId: "account",
    collectedAt: "2026-12-27T00:00:00Z",
    profile: { id: "account" },
    errors: [],
    tables: ACCOUNT_EXPORT_TABLES.map((table) => ({ table, count: 0, rows: [] })),
  };
  assert.deepEqual(accountExportFeedback(complete), {
    partial: false,
    summary: `${count} von ${count} Datenbereichen, 0 gelesene Einträge. Profil enthalten.`,
  });
  assert.equal(accountExportFeedback({ ...complete, profile: null }).partial, true);
  const partial = accountExportFeedback({
    ...complete,
    tables: complete.tables.slice(1),
    errors: ["internal private error"],
  });
  assert.equal(partial.partial, true);
  assert.match(partial.summary, new RegExp(`${count - 1} von ${count} Datenbereichen`));
  assert.doesNotMatch(partial.summary, /internal private error/);
});
test("duplicate export, wrong account and stale completion after unmount or new start are suppressed", () => {
  let owner: string | null = "first";
  let epoch = 0;
  const gate = createAccountExportGate(
    () => owner,
    () => epoch,
  );
  const first = gate.begin("first");
  assert.ok(first);
  assert.equal(gate.begin("first"), null);
  owner = "second";
  epoch++;
  assert.equal(gate.current(first, "first"), false);
  owner = "first";
  epoch++;
  assert.equal(gate.current(first, "first"), false);
  gate.invalidate();
  const later = gate.begin("first");
  assert.ok(later);
  assert.equal(gate.current(first, "first"), false);
  gate.finish(first);
  assert.equal(gate.current(later, "first"), true);
  gate.finish(later);
  assert.equal(gate.current(later, "first"), false);
  assert.equal(gate.begin("second"), null);
});
test("panel never describes its limited export as complete or a confirmed download", () => {
  const source = readFileSync(
    new URL("../src/components/settings/SecurityCenterPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /keine vollständige Kontosicherung/);
  assert.match(source, /Teilweiser Export angestoßen/);
  assert.match(source, /Ob die Datei gespeichert wurde/);
  assert.match(source, /exportGate\.current\(ticket, userId\)/);
  assert.match(source, /exportGate\.invalidate\(\)/);
  assert.match(source, /exportGate\.finish\(ticket\)/);
});
