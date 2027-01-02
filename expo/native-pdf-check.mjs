import assert from "node:assert/strict";
import { PDFDocument, degrees, StandardFonts } from "pdf-lib";
import { createNativePdfWorkshop } from "./native-pdf.js";

const token = "00000000-0000-4000-8000-000000000001";
let seq = 1;
const id = () => "00000000-0000-4000-8000-" + String(++seq).padStart(12, "0");
async function source(name, specs) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [w, h, angle] of specs) {
    const page = doc.addPage([w, h]);
    page.setRotation(degrees(angle));
    page.drawText("ALO synthetic " + name, { x: 10, y: 30, size: 12, font });
  }
  return { name, base64: await doc.saveAsBase64({ useObjectStreams: false }) };
}
const one = await source("One.pdf", [
  [111, 222, 90],
  [333, 444, 0],
]);
const two = await source("Two.pdf", [[555, 666, 0]]);
let active = true;
let input = one,
  exports = [],
  arms = [],
  disarms = [];
const bridge = {
  async armPdf(t) {
    arms.push(t);
    return true;
  },
  async disarmPdf(t) {
    disarms.push(t);
  },
  async pickPdf() {
    return input;
  },
  async exportPdf(t, encoded) {
    assert.equal(t, token);
    exports.push(encoded);
    return true;
  },
};
const session = createNativePdfWorkshop(bridge, token, () => active, id);
assert.equal(await session.pick(), null);
assert(await session.arm());
assert.equal(arms.length, 1);
assert.equal((await session.pick()).length, 2);
input = two;
assert.equal((await session.pick()).length, 3);
assert.equal(exports.length, 0);
session.move(2, -1);
session.move(1, -1);
session.rotate(1);
session.remove(2);
assert.equal(session.pages().length, 2);
assert.equal(await session.exportFile(), true);
assert.equal(exports.length, 1);
const result = await PDFDocument.load(exports[0]);
assert.deepEqual(
  result.getPages().map((p) => [p.getWidth(), p.getHeight(), p.getRotation().angle]),
  [
    [555, 666, 0],
    [111, 222, 180],
  ],
);
for (const p of result.getPages())
  assert(p.node.Contents(), "real original PDF vector/text content copied");
input = { name: "broken.pdf", base64: "not-a-pdf" };
await assert.rejects(session.pick(), /PDF/);
input = { name: "invalid.pdf", base64: "JVBERi0Kbm90IHJlYWw=" };
await assert.rejects(session.pick(), /PDF/);
const big = await source(
  "too-many.pdf",
  Array.from({ length: 61 }, () => [100, 100, 0]),
);
input = big;
await assert.rejects(session.pick(), /60/);
assert.equal(session.pages().length, 2);
let release;
bridge.pickPdf = () => new Promise((r) => (release = r));
const pending = session.pick();
active = false;
assert.equal(await session.exportFile(), null);
await session.close();
release(one);
assert.equal(await pending, null);
assert.deepEqual(session.pages(), []);
assert.equal(disarms.length, 1);
assert.equal(exports.length, 1);
const next = createNativePdfWorkshop(bridge, id(), () => true, id);
assert.deepEqual(next.pages(), []);
const none = createNativePdfWorkshop(null, id(), () => true, id);
assert.equal(await none.arm(), false);
console.log(
  "Native PDF: genuine vector/text page copy, reorder, rotations, removal, invalid/oversize page limits, explicit export and stale owner revocation passed",
);
