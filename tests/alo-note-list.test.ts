import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { notePreview, sortNoteRecords } from "../src/lib/alo-note-list";

test("note previews are short, preserve complete Unicode code points and do not change the stored text", () => {
  const full = "  Erste\n\tZeile " + "🚀".repeat(150) + " Ende  ";
  const preview = notePreview(full);
  assert.ok(preview.startsWith("Erste Zeile "));
  assert.equal(Array.from(preview).length, 141);
  assert.ok(preview.endsWith("…"));
  assert.equal(full.endsWith(" Ende  "), true);
  assert.equal(notePreview("  kurz\n  gut  "), "kurz gut");
  assert.equal(notePreview(null), "");
});

test("sorting uses actual edit timestamps or titles, without mutating records", () => {
  const a = { id: "a", body: { title: "Zug" }, updatedAt: "2026-12-01T10:00:00Z" };
  const b = { id: "b", body: { title: "Apfel" }, updatedAt: "2026-12-22T12:00:00Z" };
  const c = { id: "c", body: { title: "Öl" }, updatedAt: "not-a-date" };
  const records = [a, b, c];
  assert.deepEqual(sortNoteRecords(records, "recent"), [b, a, c]);
  assert.deepEqual(sortNoteRecords(records, "title"), [b, c, a]);
  assert.deepEqual(records, [a, b, c]);
});

test("notebook keeps full content, safe attachment actions and account-isolated controls", () => {
  const source = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  const collections = source.slice(
    source.indexOf("function Collections("),
    source.indexOf("function Shortcuts("),
  );
  assert.match(source, /<Collections\s+key=\{userId\}/);
  assert.match(collections, /<details className="alo-note-row"/);
  assert.match(collections, /<summary>/);
  assert.match(collections, /safeLink\(r.body.url\)/);
  assert.match(collections, /readAttachment\(r.body.attachment\)/);
  assert.match(collections, /download=\{a.name\}/);
  assert.match(collections, /String\(r.body.text \?\? ""\)/);
  assert.match(collections, /getAloOwner\(\) !== userId/);
  assert.match(collections, /!cloudEnabled\(userId\)/);
});
