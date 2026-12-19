import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { garagePosterLayout } from "../src/lib/gta6-garage-poster";
import { garagePhotoKey, limitImageSize, localGarageJpeg } from "../src/lib/gta6-garage-media";

test("one composition has room for every car, without hiding incomplete rows", () => {
  for (const n of [1, 2, 4, 5, 12, 13, 25, 100]) {
    const l = garagePosterLayout(n);
    assert.ok(l.rows * l.columns >= n);
    assert.ok((l.rows - 1) * l.columns < n);
    assert.ok(l.height <= 4600);
    assert.ok(l.width * l.height < 6_000_000);
  }
  assert.throws(() => garagePosterLayout(0));
  assert.throws(() => garagePosterLayout(101));
});

test("vehicle photos are isolated by account and vehicle; shrinking is proportional", () => {
  assert.notEqual(garagePhotoKey("a:b", "c"), garagePhotoKey("a", "b:c"));
  assert.notEqual(garagePhotoKey("owner", "comet"), garagePhotoKey("visitor", "comet"));
  assert.deepEqual(limitImageSize(4000, 3000, 1440), { width: 1440, height: 1080 });
  assert.throws(() => limitImageSize(12000, 12000, 1440));
});

test("invalid inputs do not reach browser image decoding", async () => {
  await assert.rejects(
    localGarageJpeg(new File(["<svg />"], "test.svg", { type: "image/svg+xml" })),
    /Wähle ein Foto/,
  );
  await assert.rejects(
    localGarageJpeg(new File([""], "test.jpg", { type: "image/jpeg" })),
    /16 MB/,
  );
});

test("garage poster uses actual local photos, offers local background and PNG, and respects reduced motion", () => {
  const panel = readFileSync("src/components/gta/Gta6GaragePoster.tsx", "utf8");
  const photoShelf = readFileSync("src/components/gta/Gta6GaragePhotoShelf.tsx", "utf8");
  const style = readFileSync("src/gta-garage-poster.css", "utf8");
  assert.match(panel, /photos\[0\]\?\.image/);
  assert.match(panel, /Eigener Hintergrund/);
  assert.match(panel, /download="alo-meine-garage.png"/);
  assert.match(photoShelf, /capture="environment"/);
  assert.doesNotMatch(panel + photoShelf, /fetch\(|https?:\/\//);
  assert.match(style, /prefers-reduced-motion: reduce/);
});
