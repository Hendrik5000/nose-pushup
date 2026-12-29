import assert from "node:assert/strict";
import test from "node:test";
import {
  knowledgeLinks,
  changeKnowledgeLink,
  readKnowledgeIds,
  clearUnavailableKnowledgeLinks,
} from "../src/lib/alo-knowledge-links.ts";
import {
  getAloOwner,
  getAloOwnerEpoch,
  setAloOwner,
  putAlo,
  listAlo,
  removeAlo,
} from "../src/lib/alo-store.ts";
test("references are IDs only, deduplicated and account-bound; incoming works; deleted target not shown", () => {
  const old = globalThis.window,
    owner = getAloOwner();
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
    writable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const a = putAlo("capture", { title: "Notiz", text: "A" });
    const b = putAlo("capture", { title: "Dokument", text: "B" });
    const t = putAlo("task", { title: "Task" });
    changeKnowledgeLink("one", epoch, a.id, b.id, true);
    changeKnowledgeLink("one", epoch, a.id, b.id, true);
    assert.deepEqual(
      readKnowledgeIds(listAlo("capture").find((row) => row.id === a.id)?.body.relatedCaptureIds),
      [b.id],
    );
    assert.deepEqual(
      knowledgeLinks(listAlo(), b.id).incoming.map((row) => row.id),
      [a.id],
    );
    assert.throws(() => changeKnowledgeLink("one", epoch, a.id, t.id, true));
    assert.throws(() => changeKnowledgeLink("one", epoch, a.id, a.id, true));
    removeAlo(b.id);
    assert.equal(knowledgeLinks(listAlo(), a.id).missing, 1);
    clearUnavailableKnowledgeLinks("one", epoch, a.id);
    assert.equal(knowledgeLinks(listAlo(), a.id).missing, 0);
    setAloOwner("two");
    assert.throws(() => changeKnowledgeLink("one", epoch, a.id, b.id, true));
  } finally {
    setAloOwner(owner);
    Object.defineProperty(globalThis, "window", { value: old, configurable: true, writable: true });
  }
});
