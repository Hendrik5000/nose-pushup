import assert from "node:assert/strict";
import test from "node:test";
import {
  miraMascotStorageKey,
  miraPetNameKey,
  normalizeMiraPetName,
  readMiraPetName,
  saveMiraPetName,
  MIRA_PET_NAME_MAX,
} from "../src/lib/mira-mascot.ts";

test("pet nicknames are optional and separately scoped by mascot and local account", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const a = miraMascotStorageKey("a");
  const b = miraMascotStorageKey("b");
  assert.notEqual(miraPetNameKey(a, "pixel"), miraPetNameKey(b, "pixel"));
  assert.equal(readMiraPetName(storage, a, "pixel"), "");
  assert.equal(saveMiraPetName(storage, a, "pixel", "  Lumi  "), "Lumi");
  assert.equal(saveMiraPetName(storage, a, "orbit", "Sky"), "Sky");
  assert.equal(readMiraPetName(storage, a, "pixel"), "Lumi");
  assert.equal(readMiraPetName(storage, a, "orbit"), "Sky");
  assert.equal(readMiraPetName(storage, b, "pixel"), "");
  assert.equal(saveMiraPetName(storage, a, "pixel", ""), "");
  assert.equal(readMiraPetName(storage, a, "orbit"), "Sky");
});

test("name normalization bounds size and handles invalid values; failed write is not reported as saved", () => {
  assert.equal(normalizeMiraPetName(undefined), "");
  assert.equal(normalizeMiraPetName("  Mira\n Pet  "), "Mira Pet");
  assert.equal(normalizeMiraPetName("A".repeat(90)).length, MIRA_PET_NAME_MAX);
  assert.throws(() =>
    saveMiraPetName(
      {
        setItem: () => {
          throw Error("offline");
        },
      },
      "key",
      "pixel",
      "Lumi",
    ),
  );
});
