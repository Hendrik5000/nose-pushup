import test from "node:test";
import assert from "node:assert/strict";
import {
  canEditMiraDocument,
  readMiraDocument,
  replaceMiraDocument,
  miraAttachmentPrompt,
} from "../src/lib/mira-document-workspace.ts";
import { getMiraSpeechSettings } from "../src/lib/mira-voice.ts";
test("editable document is explicitly read and new copy does not modify original", async () => {
  const original = {
    id: "one",
    file: new File(["Original"], "Test.md", { type: "text/markdown" }),
  };
  assert.equal(await readMiraDocument(original.file), "Original");
  const edited = replaceMiraDocument([original], original, "Edited");
  assert.equal(await edited[0].file.text(), "Edited");
  assert.equal(await original.file.text(), "Original");
  assert.equal(edited[0].id, original.id);
  assert.throws(() => replaceMiraDocument([], original, "Edited"));
  assert.throws(() => replaceMiraDocument([original], original, "a".repeat(10001)));
  assert.throws(() => replaceMiraDocument([original], original, "\u0000"));
});
test("image/document actions require explicit compatible selection, no file content read", () => {
  const img = { id: "i", file: new File(["x"], "photo.png", { type: "image/png" }) };
  const doc = { id: "t", file: new File(["text"], "test.txt", { type: "text/plain" }) };
  const pdf = { id: "p", file: new File(["x"], "test.pdf", { type: "application/pdf" }) };
  assert.equal(canEditMiraDocument(img.file), false);
  assert.equal(canEditMiraDocument(pdf.file), false);
  assert.equal(miraAttachmentPrompt([img], "summary"), null);
  assert.equal(miraAttachmentPrompt([doc], "image"), null);
  assert.match(miraAttachmentPrompt([img], "image", "en")!, /Describe/);
  assert.match(miraAttachmentPrompt([pdf], "summary")!, /Fasse/);
  assert.equal(miraAttachmentPrompt([], "image"), null);
});
test("speech selects same language voice, never opposite default", () => {
  const de = { lang: "de-DE" },
    en = { lang: "en-GB" };
  assert.equal(getMiraSpeechSettings([de, en], "en").voice, en);
  assert.equal(getMiraSpeechSettings([de], "en").voice, null);
  assert.equal(getMiraSpeechSettings([en, de]).voice, de);
});
