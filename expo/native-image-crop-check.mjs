import assert from "node:assert/strict";
import { cropTo } from "./studio-crop.ts";
import {
  centerCrop,
  cropOutput,
  validCrop,
  parseCropField,
  cropPreviewStyle,
} from "./native-image-crop.js";
const img = { width: 1920, height: 1080 };
assert.deepEqual(centerCrop(img, 1), [420, 0, 1080, 1080]);
assert.deepEqual(centerCrop(img, 16 / 9), [0, 0, 1920, 1080]);
assert.deepEqual(centerCrop(img, 9 / 16), cropTo(9 / 16, 1920, 1080));
assert.deepEqual(cropOutput(img, centerCrop(img, 1), 512), { width: 512, height: 512 });
assert.deepEqual(cropOutput(img, centerCrop(img, 16 / 9), 512), { width: 512, height: 288 });
assert.equal(cropOutput(img, [0, 0, 100, 100], 101), null);
for (const crop of [
  [-1, 0, 10, 10],
  [0, 0, 1921, 1080],
  [0, 0, 0, 10],
  [0.2, 0, 10, 10],
  [0, 0, 20, 10000],
])
  assert(!validCrop(img, crop));
assert.equal(centerCrop(img, 2), null);
assert.equal(parseCropField("0", 1), null);
assert.equal(parseCropField("1e2"), null);
assert.deepEqual(cropPreviewStyle({ width: 200, height: 100 }, [50, 0, 100, 100]), {
  aspectRatio: 1,
  width: "200%",
  height: "100%",
  left: "-50%",
  top: "0%",
});
console.log(
  "Shared Web crop presets, valid rect/output no upscale, clipped preview and malformed field refusal",
);
const { createImageWorkshop } = await import("./native-image-workshop.js");
const { readFileSync } = await import("node:fs");
const fixture = JSON.parse(
  readFileSync(new URL("./native-image-workshop-test-fixture.json", import.meta.url), "utf8"),
);
let calls = [];
const token = "00000000-0000-4000-8000-000000000701";
const bridge = {
  armImage: async () => true,
  disarmImage: async () => null,
  pickImage: async () => fixture,
  exportImage: async () => {
    throw Error("legacy cannot substitute crop");
  },
  exportCropImage: async (...args) => {
    calls.push(args);
    return { width: 4, height: 4, format: "png" };
  },
};
const session = createImageWorkshop(bridge, token, () => true);
assert.equal(await session.arm(), true);
assert.equal((await session.select()).status, "ready");
assert.deepEqual(await session.exportFile(4, "png", [4, 0, 8, 8]), {
  status: "ready",
  size: { width: 4, height: 4 },
  format: "png",
});
assert.deepEqual(calls, [[token, 4, 0, 8, 8, 4, "png"]]);
assert.equal((await session.exportFile(9, "png", [4, 0, 8, 8])).status, "invalid");
delete bridge.exportCropImage;
assert.equal((await session.exportFile(4, "png", [4, 0, 8, 8])).status, "unavailable");
await session.close();
console.log("Explicit crop export validation and exact native rectangle, no fallback");
