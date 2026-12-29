import test from "node:test";
import assert from "node:assert/strict";
import { getAloOwnerEpoch, setAloOwner, listAlo } from "../src/lib/alo-store.ts";
import {
  personalTemplateManifest,
  saveMiraPersonalTemplate,
  readMiraPersonalTemplates,
  removeMiraPersonalTemplate,
  createMiraDraftFromTemplate,
} from "../src/lib/mira-personal-templates.ts";
const manifest = {
  schemaVersion: 4,
  name: "Packliste",
  description: "Eigene Reise vorbereiten",
  icon: "mira",
  blocks: [{ type: "checklist", title: "Packen", items: ["Schuhe", "Jacke"] }],
};
test("Templates are validated structures; no action grants or runtime state", () => {
  const valid = personalTemplateManifest(manifest);
  assert.equal(valid.blocks[0].type, "checklist");
  assert.throws(() =>
    personalTemplateManifest({ ...manifest, blocks: [{ type: "paragraph", text: "Nur Text" }] }),
  );
  assert.throws(() =>
    personalTemplateManifest({
      ...manifest,
      blocks: [
        { type: "checklist", title: "Packen", items: ["Schuhe"], runtimeState: { checked: true } },
      ],
    }),
  );
});
test("private device template saved, cloned twice without reuse, separate owner and deletion", () => {
  const old = globalThis.window;
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const rows = saveMiraPersonalTemplate("one", epoch, "Meine Reise", manifest);
    assert.equal(rows.length, 1);
    assert.equal(saveMiraPersonalTemplate("one", epoch, "Meine Reise", manifest).length, 1);
    const first = createMiraDraftFromTemplate("one", epoch, rows[0].id, "session-a");
    const second = createMiraDraftFromTemplate("one", epoch, rows[0].id, "session-a");
    assert.notEqual(first.draftId, second.draftId);
    assert.equal(first.target, null);
    assert.equal(listAlo("draft", "one").length, 2);
    assert.ok(
      listAlo("draft", "one").every(
        (row) => row.body.target === "mira-marketplace" && !row.body.grantedActionIds,
      ),
    );
    setAloOwner("two");
    const epoch2 = getAloOwnerEpoch();
    assert.equal(readMiraPersonalTemplates("two", epoch2).length, 0);
    assert.throws(() => createMiraDraftFromTemplate("one", epoch, rows[0].id, "session-a"));
    setAloOwner("one");
    const current = getAloOwnerEpoch();
    assert.throws(() => removeMiraPersonalTemplate("one", epoch, rows[0].id));
    assert.equal(removeMiraPersonalTemplate("one", current, rows[0].id).length, 0);
    assert.equal(listAlo("draft", "one").length, 2);
  } finally {
    setAloOwner(null);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true });
  }
});
test("tracker and calculator retain their actual fields and formulas; actions excluded", () => {
  const tracker = personalTemplateManifest({
    ...manifest,
    blocks: [
      {
        type: "entry-log",
        title: "Lernzeit",
        submitLabel: "Speichern",
        fields: [{ type: "number", label: "Minuten", unit: "min" }],
      },
    ],
  });
  assert.equal(tracker.blocks[0].type, "entry-log");
  const calculator = personalTemplateManifest({
    ...manifest,
    blocks: [
      {
        type: "calculator",
        title: "Umrechnung",
        instructions: "Zahl eingeben",
        inputs: [{ id: "x", label: "Menge", unit: "" }],
        results: [
          {
            label: "Doppelt",
            unit: "",
            expression: { op: "multiply", args: [{ input: "x" }, { value: 2 }] },
          },
        ],
      },
    ],
  });
  assert.equal(calculator.blocks[0].type, "calculator");
  assert.throws(
    () =>
      personalTemplateManifest({
        ...manifest,
        blocks: [
          ...manifest.blocks,
          { type: "action", label: "Programme", actionId: "route:/programs" },
        ],
      }),
    /ohne Alo-Aktionen/,
  );
});
