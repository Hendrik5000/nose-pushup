import test from "node:test";
import assert from "node:assert/strict";
import {
  attachmentByteLength,
  attachmentTextPreview,
  ATTACHMENT_TEXT_PREVIEW_BYTES,
  formatAttachmentSize,
  getAttachmentKind,
  filterAttachmentRecords,
  sortAttachmentRecords,
  readAttachment,
  safeAttachmentName,
} from "../src/lib/alo-attachments";
import { readFileSync } from "node:fs";

const textAttachment = (text: string, name = "Beispiel.txt") =>
  readAttachment({
    name,
    type: "text/plain",
    data: "data:text/plain;base64," + Buffer.from(text).toString("base64"),
  })!;

test("attachment size counts actual decoded bytes, including zero and Unicode", () => {
  assert.equal(attachmentByteLength(textAttachment("")), 0);
  assert.equal(attachmentByteLength(textAttachment("€🚗")), 7);
  assert.equal(formatAttachmentSize(0), "0 Byte");
  assert.equal(formatAttachmentSize(1023), "1023 Byte");
  assert.equal(formatAttachmentSize(1024), "1 KB");
  assert.equal(formatAttachmentSize(1536), "1,5 KB");
  assert.equal(formatAttachmentSize(1024 * 1024 - 1), "1.023,9 KB");
  assert.equal(formatAttachmentSize(1024 * 1024), "1 MB");
  assert.equal(attachmentByteLength(textAttachment("Hallo")), 5);
});

test("malformed payloads and active formats never get a download link", () => {
  for (const payload of ["x", "abcde", "AA=A", "AA=", "AAAA====", "abc%20"])
    assert.equal(
      readAttachment({
        name: "test",
        type: "text/plain",
        data: "data:text/plain;base64," + payload,
      }),
      null,
    );
  assert.equal(
    readAttachment({
      name: "file.svg",
      type: "image/svg+xml",
      data: "data:image/svg+xml;base64,AAAA",
    }),
    null,
  );
  assert.equal(readAttachment({ name: "empty", type: "text/plain" }), null);
  assert.equal(
    readAttachment({ name: "test", type: "text/plain", data: "https://example.com" }),
    null,
  );
});

test("a filename remains usable without path separators or a blank download name", () => {
  assert.equal(safeAttachmentName("  ...  "), "Datei");
  assert.equal(safeAttachmentName("Ordner/Foto\\01?.jpg"), "Ordner_Foto_01_.jpg");
  assert.equal(safeAttachmentName("Schöne Datei.txt"), "Schöne Datei.txt");
  assert.equal(safeAttachmentName("test\u202Etxt.exe"), "testtxt.exe");
  const original = { name: "../Datei.txt", type: "text/plain", data: "data:text/plain;base64," };
  assert.equal(readAttachment(original)?.name, "_Datei.txt");
  assert.equal(original.name, "../Datei.txt");
});

test("text previews are bounded, keep the full attachment, and do not decode a split Unicode character", () => {
  const full = "a".repeat(ATTACHMENT_TEXT_PREVIEW_BYTES - 1) + "🚗" + "<script>alert(1)</script>";
  const attachment = textAttachment(full);
  const preview = attachmentTextPreview(attachment)!;
  assert.equal(preview.truncated, true);
  assert.equal(preview.text, "a".repeat(ATTACHMENT_TEXT_PREVIEW_BYTES - 1));
  assert.equal(attachmentByteLength(attachment), Buffer.byteLength(full));
  assert.deepEqual(attachmentTextPreview(textAttachment("<img onerror=alert(1)>")), {
    text: "<img onerror=alert(1)>",
    truncated: false,
  });
  assert.deepEqual(attachmentTextPreview(textAttachment("")), { text: "", truncated: false });
});

test("the personal file detail does not render active markup or offer a download for missing data", () => {
  const source = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  assert.match(source, /previewOpen \? attachmentTextPreview\(attachment\) : null/);
  assert.match(source, /<pre[\s\S]*?\{preview.text \|\| "Leere Datei"\}/);
  assert.match(source, /hasAttachment && !a &&/);
  assert.match(source, /\{a && \([\s\S]*?download=\{a.name\}/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
});

test("file types separate valid documents, pictures, audio and unavailable attachments", () => {
  const values = [
    null,
    textAttachment(""),
    { name: "Bild.png", type: "image/png", data: "data:image/png;base64,AAAA" },
    { name: "Ton.wav", type: "audio/wav", data: "data:audio/wav;base64,AAAA" },
    { name: "Unbekannt.svg", type: "image/svg+xml", data: "data:image/svg+xml;base64,AAAA" },
  ];
  assert.deepEqual(values.map(getAttachmentKind), [
    "none",
    "document",
    "image",
    "audio",
    "unavailable",
  ]);
  const records = values.map((attachment, id) => ({ id, body: { attachment } }));
  assert.deepEqual(
    filterAttachmentRecords(records, "unavailable").map((record) => record.id),
    [4],
  );
  assert.deepEqual(
    filterAttachmentRecords(records, "document").map((record) => record.id),
    [1],
  );
});

test("byte sorting is numeric, stable on ties and keeps missing files last", () => {
  const values = [
    null,
    textAttachment(""),
    textAttachment("a".repeat(100)),
    textAttachment("a".repeat(12)),
    textAttachment("b".repeat(12)),
    {},
  ];
  const records = values.map((attachment, id) => ({ id, body: { attachment } }));
  assert.deepEqual(
    sortAttachmentRecords(records, "smallest").map((record) => record.id),
    [1, 3, 4, 2, 0, 5],
  );
  assert.deepEqual(
    sortAttachmentRecords(records, "largest").map((record) => record.id),
    [2, 3, 4, 1, 0, 5],
  );
  assert.deepEqual(
    records.map((record) => record.id),
    [0, 1, 2, 3, 4, 5],
  );
});

test("100 synthetic records stay in the supplied selection", () => {
  const rows = Array.from({ length: 100 }, (_, id) => ({
    id,
    body: { attachment: id % 2 ? textAttachment("x".repeat(id)) : null },
  }));
  const shown = sortAttachmentRecords(filterAttachmentRecords(rows, "document"), "largest");
  assert.equal(shown.length, 50);
  assert.equal(shown[0].id, 99);
  assert.equal(shown.at(-1)?.id, 1);
  assert.ok(shown.every((row) => row.id % 2 === 1));
});
