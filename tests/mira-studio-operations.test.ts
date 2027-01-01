import assert from "node:assert/strict";
import test from "node:test";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import { changeEntries, type Entry } from "../src/lib/studio.ts";
import {
  executeMiraStudioOperation,
  executeMiraStudioTextCommand,
  parseMiraStudioOperation,
  parseMiraStudioTextCommand,
} from "../src/lib/mira-studio-operations.ts";

test("studio operations are typed and reject arbitrary tools, files and malformed structured data", () => {
  assert.equal(parseMiraStudioOperation({ kind: "list", tool: "darts" }), null);
  assert.equal(parseMiraStudioOperation({ kind: "list", tool: "pdf" }), null);
  assert.equal(
    parseMiraStudioOperation({
      kind: "create",
      tool: "prompts",
      title: "Test",
      content: "x",
      file: "path",
    }),
    null,
  );
  assert.equal(
    parseMiraStudioOperation({ kind: "create", tool: "recipes", title: "X", content: "not json" }),
    null,
  );
  assert.ok(
    parseMiraStudioOperation({
      kind: "create",
      tool: "recipes",
      title: "Reis",
      content: JSON.stringify({ raw: "100 g Reis", base: 2, method: "Kochen" }),
    }),
  );
  assert.equal(parseMiraStudioTextCommand("Speichere Vorlage: Ohne Text"), null);
  assert.equal(parseMiraStudioTextCommand("Sende meinen Prompt"), null);
  assert.deepEqual(
    JSON.parse(
      parseMiraStudioTextCommand("Erstelle Rezept: Reis | 2 | 100 g Reis | Kochen")!.content,
    ),
    { base: 2, raw: "100 g Reis", method: "Kochen" },
  );
  assert.deepEqual(
    JSON.parse(parseMiraStudioTextCommand("Erstelle Spielabend: Runde | Ada, Bea")!.content),
    { names: ["Ada", "Bea"], rounds: [] },
  );
  assert.equal(parseMiraStudioTextCommand("Bearbeite Spielabend: Runde | Ada, Bea"), null);
  assert.deepEqual(
    parseMiraStudioTextCommand("Ändere die Vorlage namens Merken mit dem Text Neu"),
    {
      tool: "prompts",
      operation: "replace",
      title: "Merken",
      content: "Neu",
    },
  );
});

test("studio text creation and editing use exact current versions and account scope", async () => {
  const localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  Object.assign(globalThis, { window: Object.assign(new EventTarget(), { localStorage }) });
  setAloOwner("studio-user");
  const scope = { owner: "studio-user", epoch: getAloOwnerEpoch() };
  let rows: Entry[] = [];
  const store = async (_scope: unknown, _tool: unknown, entry?: Entry) => {
    if (entry) rows = changeEntries(rows, entry);
    return rows;
  };
  const initial = parseMiraStudioTextCommand("Erstelle Vorlage: Merken | Eine alte Notiz")!;
  const created = await executeMiraStudioTextCommand(initial, scope, store);
  assert.equal(created.kind, "created");
  rows[0] = { ...rows[0], tag: "Bestehend", file: new File(["privat"], "beleg.txt") };
  const before = rows[0];
  const no = { read: false, write: false };
  await assert.rejects(
    executeMiraStudioOperation({ kind: "list", tool: "prompts" }, scope, no, store),
  );
  await assert.rejects(
    executeMiraStudioOperation(
      { kind: "replace", tool: "prompts", id: before.id, version: before.version, content: "x" },
      scope,
      { read: true, write: false },
      store,
    ),
    /nicht freigegeben/,
  );
  const edit = parseMiraStudioTextCommand("Bearbeite Vorlage: Merken | Neue Notiz")!;
  const updated = await executeMiraStudioTextCommand(edit, scope, store);
  assert.equal(updated.kind, "updated");
  assert.equal(rows[0].text, "Neue Notiz");
  assert.equal(rows[0].id, before.id);
  assert.notEqual(rows[0].version, before.version);
  assert.equal(rows[0].tag, "Bestehend");
  assert.equal(rows[0].file, before.file);
  await assert.rejects(
    executeMiraStudioOperation(
      {
        kind: "replace",
        tool: "prompts",
        id: before.id,
        version: before.version,
        content: "falsch",
      },
      scope,
      { read: true, write: true },
      store,
    ),
    /geändert/,
  );
  const listed = await executeMiraStudioOperation(
    { kind: "list", tool: "prompts" },
    scope,
    { read: true, write: false },
    store,
  );
  assert.equal(listed.kind, "list");
  assert.doesNotMatch(JSON.stringify(listed), /Neue Notiz/);
  setAloOwner("another-studio-user");
  await assert.rejects(executeMiraStudioTextCommand(edit, scope, store), /Konto gewechselt/);
  assert.equal(rows[0].text, "Neue Notiz");
});
