import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  addGaragePhoto,
  garagePhotoKey,
  moveGaragePhoto,
  readGaragePhotos,
  reorderGaragePhotos,
} from "../src/lib/gta6-garage-media";

const makePhotos = () =>
  ["a", "b", "c"].map((id) => ({ id, image: new Blob([id], { type: "image/jpeg" }) }));

test("promoting a photo to title preserves every original image and id", () => {
  const rows = makePhotos();
  const next = reorderGaragePhotos(rows, "c", 0);
  assert.deepEqual(
    next.map((row) => row.id),
    ["c", "a", "b"],
  );
  assert.equal(next[0].image, rows[2].image);
  assert.equal(next[1].image, rows[0].image);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["a", "b", "c"],
  );
});

test("reorder handles both directions, no-op, unknown photo and invalid positions", () => {
  const rows = makePhotos();
  assert.deepEqual(
    reorderGaragePhotos(rows, "a", 2).map((row) => row.id),
    ["b", "c", "a"],
  );
  assert.deepEqual(
    reorderGaragePhotos(rows, "c", 1).map((row) => row.id),
    ["a", "c", "b"],
  );
  for (const [id, position] of [
    ["a", -1],
    ["a", 0],
    ["b", 9],
    ["x", 0],
    ["b", 1.5],
  ] as const) {
    assert.equal(reorderGaragePhotos(rows, id, position), rows);
  }
  assert.notEqual(garagePhotoKey("one", "car"), garagePhotoKey("two", "car"));
  assert.notEqual(garagePhotoKey("one", "car"), garagePhotoKey("one", "other-car"));
});

test("shelf and poster use stored first image; position choice goes through existing write guard", () => {
  const shelf = readFileSync("src/components/gta/Gta6GaragePhotoShelf.tsx", "utf8");
  const poster = readFileSync("src/components/gta/Gta6GaragePoster.tsx", "utf8");
  const media = readFileSync("src/lib/gta6-garage-media.ts", "utf8");
  assert.match(shelf, /<Photo key=\{photos\[0\]\.id\}/);
  assert.match(
    shelf,
    /void apply\(\(\) => moveGaragePhoto\(userId, vehicleId, photo.id, position\)\)/,
  );
  assert.match(shelf, /if \(pending.current \|\| removing\) return;/);
  assert.match(shelf, /disabled=\{busy \|\| removing \|\| photos.length < 2\}/);
  assert.match(poster, /photos\[0\]\?\.image/);
  assert.match(media, /updatePhotos\(userId, vehicleId, \(rows\) => reorderGaragePhotos/);
  assert.match(media, /inPhotoDb<GaragePhoto\[\]>\("readwrite"/);
  assert.match(media, /const key = garagePhotoKey\(userId, vehicleId\)/);
});

test("write wrapper reorders latest stored rows only for the chosen account and vehicle", async () => {
  const values = new Map<string, ReturnType<typeof makePhotos>>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  // A minimal synthetic IndexedDB transport. The actual photo read/write code is exercised.
  const fake = {
    open() {
      const request: { result?: unknown; onsuccess?: () => void } = {};
      request.result = {
        close() {},
        transaction() {
          const transaction: { oncomplete?: () => void; objectStore: () => unknown } = {
            objectStore() {
              return {
                get(key: string) {
                  const read: { result?: ReturnType<typeof makePhotos>; onsuccess?: () => void } =
                    {};
                  queueMicrotask(() => {
                    read.result = values.get(key);
                    read.onsuccess?.();
                    queueMicrotask(() => transaction.oncomplete?.());
                  });
                  return read;
                },
                put(rows: ReturnType<typeof makePhotos>, key: string) {
                  values.set(key, [...rows]);
                },
                delete(key: string) {
                  values.delete(key);
                },
              };
            },
          };
          return transaction;
        },
      };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: fake });
  try {
    const rows = makePhotos();
    values.set(garagePhotoKey("one", "car"), rows);
    values.set(garagePhotoKey("two", "car"), rows);
    values.set(garagePhotoKey("one", "other-car"), rows);
    const newPhoto = { id: "d", image: new Blob(["d"]) };
    await addGaragePhoto("one", "car", newPhoto);
    await addGaragePhoto("one", "car", newPhoto);
    await moveGaragePhoto("one", "car", "c", 0);
    assert.deepEqual(
      (await readGaragePhotos("one", "car")).map((row) => row.id),
      ["c", "a", "b", "d"],
    );
    assert.deepEqual(await readGaragePhotos("two", "car"), rows);
    assert.deepEqual(await readGaragePhotos("one", "other-car"), rows);
    await moveGaragePhoto("one", "car", "missing", 0);
    assert.equal((await readGaragePhotos("one", "car"))[0].id, "c");
  } finally {
    if (previous) Object.defineProperty(globalThis, "indexedDB", previous);
    else Reflect.deleteProperty(globalThis, "indexedDB");
  }
});

test("camera and library selection prepare a preview without writing until explicit confirmation", () => {
  const panel = readFileSync("src/components/gta/Gta6GaragePhotoShelf.tsx", "utf8");
  const selection = panel.slice(
    panel.indexOf("function select("),
    panel.indexOf("function savePreview("),
  );
  assert.match(selection, /localGarageJpeg\(file\)/);
  assert.match(selection, /if \(!mounted.current\) return;/);
  assert.match(selection, /setPreview\(\{ id: crypto.randomUUID\(\), image \}\)/);
  assert.doesNotMatch(selection, /addGaragePhoto\(/);
  const save = panel.slice(
    panel.indexOf("function savePreview("),
    panel.indexOf("const actionClass"),
  );
  assert.match(save, /addGaragePhoto\(userId, vehicleId, selected\)/);
  assert.match(save, /updated.some\(\(row\) => row.id === selected.id\)/);
  assert.match(panel, /onClick=\{savePreview\}/);
  assert.match(panel, /Noch nicht gespeichert/);
  assert.match(panel, /Verwerfen/);
  assert.match(panel, /capture="environment"/);
});
