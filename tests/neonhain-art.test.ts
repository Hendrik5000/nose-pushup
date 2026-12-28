import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isNeonhainArtRequest } from "../src/lib/neonhain-art.ts";

test("Neonhain: nur der eigene, abgeschottete Spielrahmen bekommt das Bildpaket", () => {
  const frame = {} as Window;
  const ask = { type: "alo:neonhain:art-request:v1" };
  assert.ok(isNeonhainArtRequest({ source: frame, origin: "null", data: ask }, frame));
  for (const event of [
    { source: {} as Window, origin: "null", data: ask },
    { source: frame, origin: "https://example.test", data: ask },
    { source: frame, origin: "null", data: null },
    { source: frame, origin: "null", data: { type: "other" } },
  ])
    assert.equal(isNeonhainArtRequest(event, frame), false);
  assert.equal(isNeonhainArtRequest({ source: null, origin: "null", data: ask }, null), false);
});

test("Neonhain: Bildpaket ist vollständig, begrenzt und enthält beide Spielfiguren", () => {
  const pack = readFileSync(new URL("../src/assets/neonhain/city-art.bin", import.meta.url));
  assert.equal(pack.toString("latin1", 0, 4), "NHA1");
  assert.ok(pack.length < 9_000_000, "Ladezeit am Handy");
  const length = pack.readUInt32LE(4);
  const meta = JSON.parse(pack.toString("utf8", 8, 8 + length));
  const body = pack.length - 8 - length;
  const cast = JSON.parse(
    readFileSync(new URL("../scripts/neonhain-people.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(
    Object.keys(meta.people).sort(),
    [...Object.keys(cast.people), ...Object.keys(cast.dogs)].sort(),
  );
  for (const [id, person] of Object.entries<Record<string, [number, number]>>(meta.people))
    for (const part of ["verts", "index", "inverse", "color", "relief"])
      assert.ok(person[part][0] + person[part][1] <= body, id + " " + part);
  assert.ok(
    readFileSync(
      new URL("../src/assets/neonhain/LICENSE-microsoft-rocketbox.txt", import.meta.url),
      "utf8",
    ).includes("Copyright (c) 2020 Microsoft"),
  );
});
