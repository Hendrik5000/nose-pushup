import assert from "node:assert/strict";
import { test } from "node:test";
import { getAloOwner, listAlo, putAlo, setAloOwner } from "../src/lib/alo-store";
import { saveAloSharedCopy } from "../src/lib/alo-share-copy";
test("private app copy is explicit, idempotent and account scoped", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const previous = getAloOwner();
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  try {
    setAloOwner("alice");
    putAlo("collection", { title: "Meine Sammlung" }, "collection", "alice");
    const attachment = {
      name: "Foto.png",
      type: "image/png",
      data: "data:image/png;base64,aGVsbG8=",
    };
    const input = {
      userId: "alice",
      title: "Ausgewählte Antwort",
      text: "Hallo",
      source: "Mira",
      attachment,
      requestId: "one",
    };
    const first = saveAloSharedCopy(input);
    assert.equal(first.body.attachment, undefined);
    assert.equal(saveAloSharedCopy(input).id, first.id);
    assert.equal(listAlo("capture", "alice").length, 1);
    assert.throws(() => saveAloSharedCopy({ ...input, text: "changed" }), /bereits verwendet/);
    const second = saveAloSharedCopy({
      ...input,
      requestId: "two",
      includeAttachment: true,
      collectionId: "collection",
      plan: {
        title: "Liegestütze",
        exercise_id: "pushup",
        sets: 2,
        reps: 5,
        rest_s: 30,
        rationale: "Technik zuerst.",
      },
    });
    assert.deepEqual(second.body.attachment, attachment);
    assert.equal(second.body.collectionId, "collection");
    assert.equal((second.body.plan as { sets: number }).sets, 2);
    assert.throws(
      () =>
        saveAloSharedCopy({
          ...input,
          requestId: "three",
          includeAttachment: true,
          attachment: { name: "x", type: "text/html", data: "data:text/html;base64,YQ==" },
        }),
      /ungültig/,
    );
    assert.throws(
      () => saveAloSharedCopy({ ...input, requestId: "three", collectionId: "missing" }),
      /nicht mehr verfügbar/,
    );
    setAloOwner("bob");
    assert.throws(() => saveAloSharedCopy({ ...input, requestId: "three" }), /Konto geändert/);
    assert.deepEqual(listAlo("capture", "bob"), []);
    assert.equal(listAlo("capture", "alice").length, 2);
  } finally {
    setAloOwner(previous);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
