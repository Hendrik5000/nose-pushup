import assert from "node:assert/strict";
import { test } from "node:test";
import { putAlo, removeAlo } from "../src/lib/alo-store";
import {
  buildMiraDraftRevisionHistory,
  getMiraMarketplaceDraft,
  miraMarketplaceDraftRecordId,
  restoreMiraMarketplaceDraftVersion,
  validateMiraDraftHistory,
} from "../src/lib/mira-marketplace-drafts";
import { getMiraPersonalApp, installMiraPersonalApp } from "../src/lib/mira-personal-apps";
import { validateMarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring";

const manifest = (name: string) =>
  validateMarketplaceAuthoredManifest({
    schemaVersion: 1,
    name,
    description: "Private Test-App",
    icon: "training",
    blocks: [{ type: "action", label: "Training", actionId: "route:/programs" }],
  });

test("private revision history supports restore, isolation and no installed app changes", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const window = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: window });
  try {
    const id = "draft-one";
    const a = manifest("Version 1"),
      b = manifest("Version 2"),
      c = manifest("Version 3");
    function save(next: typeof a, previous?: typeof a) {
      const versions = buildMiraDraftRevisionHistory("alice", id, next, previous);
      putAlo(
        "draft",
        {
          target: "mira-marketplace",
          draftId: id,
          sessionId: "session",
          manifest: next,
          targetApp: null,
          providerLabel: "test",
          versions,
        },
        miraMarketplaceDraftRecordId(id),
        "alice",
      );
    }
    save(a);
    save(b, a);
    installMiraPersonalApp("alice", id);
    save(c, b);
    let current = getMiraMarketplaceDraft("alice", id)!;
    assert.deepEqual(
      current.versions.map((v) => v.manifest.name),
      ["Version 2", "Version 1"],
    );
    assert.equal(getMiraMarketplaceDraft("bob", id), null);
    assert.throws(() => restoreMiraMarketplaceDraftVersion("bob", id, current.versions[0].id, c));
    assert.throws(
      () => restoreMiraMarketplaceDraftVersion("alice", id, current.versions[0].id, a),
      /geändert/,
    );
    const setItem = window.localStorage.setItem;
    window.localStorage.setItem = () => {
      throw new Error("quota");
    };
    assert.throws(
      () => restoreMiraMarketplaceDraftVersion("alice", id, current.versions[1].id, c),
      /quota/,
    );
    assert.equal(getMiraMarketplaceDraft("alice", id)?.manifest.name, "Version 3");
    window.localStorage.setItem = setItem;
    const restored = restoreMiraMarketplaceDraftVersion("alice", id, current.versions[1].id, c);
    assert.equal(restored.manifest.name, "Version 1");
    assert.equal(getMiraMarketplaceDraft("alice", id)?.manifest.name, "Version 1");
    assert.equal(restored.versions[0].manifest.name, "Version 3");
    assert.equal(getMiraPersonalApp("alice", id)?.manifest.name, "Version 2");
    save(manifest("Version 4"), restored.manifest);
    save(manifest("Version 5"), manifest("Version 4"));
    current = getMiraMarketplaceDraft("alice", id)!;
    assert.equal(current.versions.length, 3);
    removeAlo(miraMarketplaceDraftRecordId(id), "alice");
    assert.equal(getMiraMarketplaceDraft("alice", id), null);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("malformed history cannot reintroduce unregistered actions", () => {
  const savedAt = "2026-12-22T11:00:00.000Z";
  const valid = { id: "good", savedAt, manifest: manifest("Safe") };
  const invalid = {
    id: "bad",
    savedAt,
    manifest: { ...valid.manifest, blocks: [{ type: "action", label: "Bad", actionId: "unsafe" }] },
  };
  assert.deepEqual(
    validateMiraDraftHistory([invalid, valid, valid]).map((v) => v.id),
    ["good"],
  );
});
