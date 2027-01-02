import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  validImagePreview,
  imageTarget,
  parseLongest,
  createImageWorkshop,
} from "./native-image-workshop.js";
const token = "00000000-0000-4000-8000-000000000501";
const fixture = JSON.parse(
  readFileSync(new URL("./native-image-workshop-test-fixture.json", import.meta.url), "utf8"),
);
assert(validImagePreview(fixture));
for (const bad of [
  { ...fixture, width: 0 },
  { ...fixture, height: 3000 },
  { ...fixture, uri: "https://bad" },
  { ...fixture, preview: "AAAA" },
  { ...fixture, preview: "https://example.test/x" },
])
  assert(!validImagePreview(bad));
assert.deepEqual(imageTarget(2048, 1024, 512), { width: 512, height: 256 });
assert.deepEqual(imageTarget(16, 8, 7), { width: 7, height: 4 });
assert.equal(imageTarget(16, 8, 17), null);
assert.equal(parseLongest("16", 16), 16);
for (const value of ["", "1e2", "-1", "17", "0", "16.5"])
  assert.equal(parseLongest(value, 16), null);
let calls = [],
  valid = true,
  result = fixture,
  exportResult = { width: 8, height: 4, format: "jpeg" };
const bridge = {
  armImage: async (t) => {
    calls.push(["arm", t]);
    return true;
  },
  disarmImage: async (t) => {
    calls.push(["disarm", t]);
    return true;
  },
  pickImage: async (t) => {
    calls.push(["pick", t]);
    return result;
  },
  exportImage: async (t, n, f) => {
    calls.push(["export", t, n, f]);
    return exportResult;
  },
};
const work = createImageWorkshop(bridge, token, () => valid);
assert.equal((await work.select()).status, "unavailable");
assert.equal(await work.arm(), true);
assert.deepEqual(calls, [["arm", token]]);
assert.equal((await work.exportFile(8, "jpeg")).status, "unavailable");
assert.equal((await work.select()).status, "ready");
assert.deepEqual(await work.exportFile(8, "jpeg"), {
  status: "ready",
  size: { width: 8, height: 4 },
  format: "jpeg",
});
result = null;
assert.equal((await work.select()).status, "cancelled");
assert.equal((await work.exportFile(8, "jpeg")).status, "ready");
exportResult = { width: 99, height: 99, format: "jpeg" };
assert.equal((await work.exportFile(8, "jpeg")).status, "failed");
assert.equal((await work.exportFile(17, "jpeg")).status, "invalid");
result = { ...fixture, preview: "bad" };
assert.deepEqual(await work.select(), { status: "failed", reset: true });
assert.equal((await work.exportFile(8, "jpeg")).status, "unavailable");
let release;
bridge.pickImage = () =>
  new Promise((resolve) => {
    release = resolve;
  });
const stale = work.select();
assert.equal((await work.select()).status, "unavailable");
valid = false;
release(fixture);
assert.equal((await stale).status, "stale");
await work.close();
assert(calls.some(([kind]) => kind === "disarm"));
assert.equal((await work.select()).status, "unavailable");
const absent = createImageWorkshop(null, token, () => true);
assert.equal(await absent.arm(), false);
console.log(
  "Image workshop owner lease, bounded preview, no upscaling, explicit export, cancellation and stale responses verified (synthetic bridge)",
);
