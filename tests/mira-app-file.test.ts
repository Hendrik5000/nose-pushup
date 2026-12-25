import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MIRA_APP_FILE_MAX_BYTES,
  parseMiraAppFile,
  serializeMiraAppFile,
} from "../src/lib/mira-app-file";
import {
  createImportedMiraMarketplaceDraft,
  getMiraMarketplaceDraft,
  listMiraMarketplaceDrafts,
} from "../src/lib/mira-marketplace-drafts";

const sample = {
  schemaVersion: 4,
  name: "Leseliste",
  description: "Meine private App.",
  icon: "mira",
  blocks: [
    { type: "checklist", title: "Bücher", items: ["Lesen"] },
    { type: "action", label: "Programme", actionId: "route:/programs" },
  ],
};

test("app file round trips only the blueprint through the real manifest validator", () => {
  const serialized = serializeMiraAppFile(sample);
  assert.deepEqual(Object.keys(JSON.parse(serialized)), ["type", "version", "manifest"]);
  assert.deepEqual(parseMiraAppFile(serialized), sample);
  assert.throws(() => serializeMiraAppFile({ ...sample, userId: "private" }));
  const legacy = { ...sample, schemaVersion: 1 };
  assert.deepEqual(parseMiraAppFile(serializeMiraAppFile(legacy)), legacy);
  assert.throws(() => parseMiraAppFile(JSON.stringify({ ...JSON.parse(serialized), grants: [] })));
});

test("app file refuses malformed, oversized, future, or active-content input", () => {
  assert.throws(() => parseMiraAppFile("{"));
  assert.throws(() => parseMiraAppFile(JSON.stringify(sample)));
  assert.throws(() => parseMiraAppFile("x".repeat(MIRA_APP_FILE_MAX_BYTES + 1)));
  const base = JSON.parse(serializeMiraAppFile(sample));
  assert.throws(() => parseMiraAppFile(JSON.stringify({ ...base, version: 2 })));
  assert.throws(() =>
    parseMiraAppFile(JSON.stringify({ ...base, manifest: { ...sample, code: "<script>" } })),
  );
  assert.throws(() =>
    parseMiraAppFile(
      JSON.stringify({
        ...base,
        manifest: { ...sample, blocks: [{ type: "action", label: "No", actionId: "invalid" }] },
      }),
    ),
  );
});

test("import creates new private drafts without installing, reusing identity, or sharing", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  try {
    assert.throws(() => createImportedMiraMarketplaceDraft("", sample));
    const first = createImportedMiraMarketplaceDraft(
      "one",
      parseMiraAppFile(serializeMiraAppFile(sample)),
    );
    const second = createImportedMiraMarketplaceDraft("one", sample);
    assert.notEqual(first.draftId, second.draftId);
    assert.notEqual(first.sessionId, second.sessionId);
    assert.deepEqual(first.manifest, sample);
    assert.equal(first.targetApp, null);
    assert.deepEqual(first.versions, []);
    assert.deepEqual(getMiraMarketplaceDraft("one", first.draftId)?.manifest, sample);
    assert.equal(getMiraMarketplaceDraft("two", first.draftId), null);
    assert.equal(listMiraMarketplaceDrafts("one").length, 2);
    assert.equal(listMiraMarketplaceDrafts("two").length, 0);
    assert.throws(() => createImportedMiraMarketplaceDraft("one", { ...sample, code: "x" }));
    assert.equal(listMiraMarketplaceDrafts("one").length, 2);
    assert.doesNotMatch([...values.values()].join(" "), /grantedActionIds|mira-personal-app/);
  } finally {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("file selection is only a preview; explicit current-account confirmation saves the draft", () => {
  const panel = readFileSync("src/components/mira/MiraMarketplaceDraftsPanel.tsx", "utf8");
  const reader = panel.slice(
    panel.indexOf("const readAppFile"),
    panel.indexOf("const importDraft"),
  );
  assert.match(reader, /file.size > MIRA_APP_FILE_MAX_BYTES/);
  assert.match(reader, /parseMiraAppFile\(await file.text\(\)\)/);
  assert.match(reader, /if \(!stillCurrent\(\)\) return;/);
  assert.doesNotMatch(reader, /createImportedMiraMarketplaceDraft|putAlo|installMiraPersonalApp/);
  assert.match(panel, /filePreview\?\.owner === userId/);
  assert.match(panel, /activeOwner.current !== userId \|\| importing.current/);
  assert.match(panel, /onClick=\{importDraft\}/);
  assert.match(panel, /downloadMiraAppFile\(manifest\)/);
  const installed = readFileSync("src/components/mira/MiraPersonalAppsPanel.tsx", "utf8");
  assert.match(installed, /downloadMiraAppFile\(app.manifest\)/);
});
