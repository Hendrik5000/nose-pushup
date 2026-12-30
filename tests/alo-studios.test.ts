import test from "node:test";
import assert from "node:assert/strict";
import { setAloOwner, getAloOwnerEpoch, getAloOwner } from "../src/lib/alo-store";
import {
  checkScope,
  changeEntries,
  entryKey,
  ingredients,
  scoreboard,
  newItem,
  studios,
} from "../src/lib/studio";
import { itineraryMarkup, offlineCopy } from "../src/lib/studio-travel";
import { inspectPdf, composePdf } from "../src/lib/studio-media";
import { PDFDocument } from "pdf-lib";
test("twelve tools and account isolation even after A B A", () => {
  assert.equal(Object.keys(studios).length, 12);
  const prior = getAloOwner();
  try {
    setAloOwner("account-one");
    const a = { owner: "account-one", epoch: getAloOwnerEpoch() };
    checkScope(a);
    const b = { owner: "account-two", epoch: a.epoch };
    assert.notEqual(entryKey(a, "travel"), entryKey(b, "travel"));
    assert.throws(() => checkScope(b));
    setAloOwner(b.owner);
    assert.throws(() => checkScope(a));
    setAloOwner(a.owner);
    assert.throws(() => checkScope(a));
  } finally {
    setAloOwner(prior);
  }
});
test("stale edits and deletes do not replace newer local work", () => {
  const original = newItem("Trip");
  const rows = changeEntries([], original);
  const newer = changeEntries(rows, { ...rows[0], text: "New" });
  assert.throws(() => changeEntries(newer, rows[0]));
  assert.throws(() => changeEntries(newer, rows[0], true));
  assert.equal(newer[0].text, "New");
  assert.deepEqual(changeEntries(newer, newer[0], true), []);
  assert.throws(() => changeEntries([], newItem("  ")));
});
test("offline notes and checkboxes escape active content", async () => {
  const r = newItem(
    "<hello>",
    "[x] First\n[ ] <script>bad()</script>",
    new File(["example"], 'x" onfocus="bad', { type: "text/plain" }),
  );
  const html = itineraryMarkup(r, "data:text/plain;base64,YQ==");
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes('onfocus="bad'));
  assert.match(html, /&lt;hello&gt;/);
  assert.equal(html.match(/type="checkbox"/g)?.length, 2);
  assert.ok(!itineraryMarkup(r, "javascript:alert(1)").includes("javascript:"));
  await assert.rejects(
    offlineCopy({ ...r, file: new File(["x"], "x.html", { type: "text/html" }) }),
  );
});
test("recipes scale amounts without changing the saved original or free text", () => {
  assert.deepEqual(ingredients("0,5 kg Reis\nSalz\n2 Eier", 2, 4), ["1 kg Reis", "Salz", "4 Eier"]);
  assert.throws(() => ingredients("Test", 0, 1));
  assert.throws(() => ingredients("1 kg\n".repeat(21), 2, 3));
});
test("local game has independent rounds, no XP and no invalid values", () => {
  assert.deepEqual(
    scoreboard(
      ["A", "B"],
      [
        [1, -2],
        [0, 4],
      ],
    ),
    [
      { name: "B", total: 2 },
      { name: "A", total: 1 },
    ],
  );
  assert.throws(() => scoreboard(["A", "a"], []));
  assert.throws(() => scoreboard(["A", "B"], [[1, Infinity]]));
});
test("local PDF merging preserves original bytes, order and rotations", async () => {
  const file = async (w: number) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([w, 300]);
    return new File([new Uint8Array(await pdf.save())], "a.pdf", { type: "application/pdf" });
  };
  const a = await file(200),
    b = await file(400),
    before = await a.arrayBuffer();
  const [first] = await inspectPdf(a),
    [second] = await inspectPdf(b);
  const combined = await composePdf([second, { ...first, turns: 1 }]);
  const pdf = await PDFDocument.load(await combined.arrayBuffer());
  assert.deepEqual(
    pdf.getPages().map((p) => [p.getWidth(), p.getRotation().angle]),
    [
      [400, 0],
      [200, 90],
    ],
  );
  assert.deepEqual(await a.arrayBuffer(), before);
  await assert.rejects(inspectPdf(new File(["broken"], "not.pdf")));
});
