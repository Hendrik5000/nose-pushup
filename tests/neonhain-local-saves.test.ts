import { test } from "node:test";
import assert from "node:assert/strict";
import { NEONHAIN_FACE_DEFAULT, parseNeonhainFace } from "../src/lib/neonhain-face.ts";
import {
  neonhainSaveReply,
  normalizeNeonhainSave,
  parseNeonhainExport,
  readNeonhainSlot,
  writeNeonhainSlot,
} from "../src/lib/neonhain-local-saves.ts";

function file(score = 10) {
  return {
    version: 1,
    score,
    checkpoints: 2,
    balance: 250,
    active: {
      model: "kaito",
      color: "#125555",
      original: "#125555",
      fuel: 80,
      damage: 5,
      visual: { paint: "stock", rim: "bronze", seat: "sand", body: "sport" },
    },
    activeBay: -1,
    garage: [null, null, null],
    tuning: [["kaito", "track"]],
    receipts: ["wellen:meal"],
  };
}
test("Neonhain-Speicherplätze sind pro Konto getrennt; Import überschreibt nur seinen Platz", () => {
  const data = new Map<string, string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  };
  assert.ok(writeNeonhainSlot(store, "user-a", 0, file(100)));
  assert.ok(writeNeonhainSlot(store, "user-a", 1, file(200)));
  assert.equal(readNeonhainSlot(store, "user-b", 0), null);
  const input = parseNeonhainExport(JSON.stringify(file(150)));
  assert.ok(input && writeNeonhainSlot(store, "user-a", 0, input));
  assert.equal(readNeonhainSlot(store, "user-a", 0)?.game.score, 150);
  assert.equal(readNeonhainSlot(store, "user-a", 1)?.game.score, 200);
  assert.equal(writeNeonhainSlot(store, "user-a", 0, { ...file(), version: 2 }), false);
  assert.equal(readNeonhainSlot(store, "user-a", 0)?.game.score, 150);
});
test("Neonhain exportiert keine Fremdfelder und nimmt keine ungeprüften Modelle oder Antworten an", () => {
  assert.equal(
    normalizeNeonhainSave({ ...file(), garage: [null, null, { model: "constructor" }] }),
    null,
  );
  assert.equal(
    normalizeNeonhainSave({ ...file(), receipts: ["wellen:meal", "wellen:meal"] }),
    null,
  );
  assert.equal(parseNeonhainExport(" ".repeat(20_000)), null);
  const normalized = normalizeNeonhainSave({ ...file(), privateField: "not kept" });
  assert.ok(normalized && !("privateField" in normalized));
  const frame = {} as Window;
  const data = {
    type: "alo:neonhain:save-reply:v1",
    token: "verified",
    action: "capture",
    ok: true,
    game: file(),
  };
  assert.equal(
    neonhainSaveReply({ origin: "null", source: {} as Window, data }, frame, "verified", "capture"),
    null,
  );
  assert.equal(
    neonhainSaveReply(
      { origin: "https://other.invalid", source: frame, data },
      frame,
      "verified",
      "capture",
    ),
    null,
  );
  assert.equal(
    neonhainSaveReply({ origin: "null", source: frame, data }, frame, "stale", "capture"),
    null,
  );
  assert.equal(
    neonhainSaveReply({ origin: "null", source: frame, data }, frame, "verified", "capture")?.game
      ?.score,
    10,
  );
});

test("optional face is saved per account, old saves remain valid and photos are never retained", () => {
  const values = new Map<string, string>();
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const face = { ...NEONHAIN_FACE_DEFAULT, nose: 118, eyes: 83 };
  assert.deepEqual(normalizeNeonhainSave(file()), file());
  assert.equal(parseNeonhainFace({ ...face, nose: Infinity }), null);
  assert.equal(parseNeonhainFace({ ...face, skin: "url(evil)" }), null);
  assert.equal(normalizeNeonhainSave({ ...file(), face: { ...face, jaw: 900 } }), null);
  assert.ok(
    writeNeonhainSlot(store, "user-a", 0, { ...file(), face: { ...face, photo: "secret" } }),
  );
  assert.deepEqual(readNeonhainSlot(store, "user-a", 0)?.game.face, face);
  assert.equal(readNeonhainSlot(store, "user-b", 0), null);
  assert.ok([...values.values()].every((text) => !text.includes("secret")));
});

test("the four new road models are preserved in active car, garage bay, tuning and export", () => {
  for (const model of ["porscheTaycan", "porscheCayenne", "mercedesC", "mercedesG"]) {
    const snapshot = file();
    const car = { ...snapshot.active, model };
    const game = {
      ...snapshot,
      active: car,
      garage: [car, null, null],
      activeBay: 0,
      tuning: [[model, "track"]],
    };
    const normalized = normalizeNeonhainSave(game);
    assert.deepEqual(normalized, game);
    assert.deepEqual(parseNeonhainExport(JSON.stringify(game)), game);
  }
  assert.equal(
    normalizeNeonhainSave({ ...file(), active: { ...file().active, model: "fake" } }),
    null,
  );
});

const street = () => ({
  look: "kai",
  outfit: "red",
  outfits: ["kai", "lina", "red"],
  cash: 1200,
  armor: 50,
  contraband: 3,
  weapons: [
    ["pistol", 15, 40],
    ["bat", 0, 0],
  ],
  pets: ["beagle"],
  pet: "beagle",
});
test("Neonhain sichert Geld, Kleidung, Ausrüstung und Hund, alte Stände bleiben gültig", () => {
  const saved = normalizeNeonhainSave({ ...file(), street: { ...street(), secret: "x" } });
  assert.deepEqual(saved?.street, street());
  assert.equal(normalizeNeonhainSave(file())?.street, undefined);
  for (const broken of [
    { look: "constructor" },
    { outfit: "suit" },
    { outfits: ["kai", "kai", "red"] },
    { cash: -1 },
    { cash: 1.5 },
    { armor: 101 },
    { contraband: 1000 },
    { weapons: [["pistol", 16, 0]] },
    {
      weapons: [
        ["bat", 0, 0],
        ["bat", 0, 0],
      ],
    },
    { weapons: [["toString", 0, 0]] },
    { pet: "shepherd" },
    { pets: ["cat"], pet: null },
  ])
    assert.equal(
      normalizeNeonhainSave({ ...file(), street: { ...street(), ...broken } }),
      null,
      JSON.stringify(broken),
    );
});
