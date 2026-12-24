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

test("note tags are normalized and case-insensitively deduplicated; invalid tags are ignored", async () => {
  const { normalizeNoteTag, readNoteTags, collectNoteTags } =
    await import("../src/lib/alo-note-list");
  assert.equal(normalizeNoteTag("  Meine   Schule  "), "Meine Schule");
  assert.equal(normalizeNoteTag("x".repeat(41)), "");
  assert.deepEqual(readNoteTags(["Schule", " schule ", "Mathe", null, "", "x".repeat(41)]), [
    "Schule",
    "Mathe",
  ]);
  assert.deepEqual(
    collectNoteTags([
      { body: { tags: ["Schule", "Mathe"] } },
      { body: { tags: ["schule", "Sport"] } },
    ]),
    ["Mathe", "Schule", "Sport"],
  );
  assert.equal(readNoteTags(Array.from({ length: 15 }, (_, index) => String(index))).length, 12);
});

test("favorite and tag filters use exact membership and intersections", async () => {
  const { matchesNoteFilters } = await import("../src/lib/alo-note-list");
  const a = { favorite: true, tags: ["Mathe", "Schule"] };
  assert.equal(matchesNoteFilters(a, true, false, ["mathe", "schule"]), true);
  assert.equal(matchesNoteFilters(a, true, false, ["Mathe", "Sport"]), false);
  assert.equal(matchesNoteFilters(a, false, true, []), false);
  assert.equal(matchesNoteFilters({ favorite: "true", tags: [] }, true, false, []), false);
  assert.equal(matchesNoteFilters({ tags: [] }, false, true, []), true);
});

test("note text search preserves original offsets, ignores case, and treats metacharacters literally", async () => {
  const { findNoteTextMatches } = await import("../src/lib/alo-note-list");
  assert.deepEqual(findNoteTextMatches("Ab [x] und [X]", "[x]"), [
    { start: 3, end: 6 },
    { start: 11, end: 14 },
  ]);
  assert.deepEqual(findNoteTextMatches("abc", ".*"), []);
  assert.deepEqual(findNoteTextMatches("x".repeat(1000), "x", 3), [
    { start: 0, end: 1 },
    { start: 1, end: 2 },
    { start: 2, end: 3 },
  ]);
  assert.deepEqual(findNoteTextMatches("x".repeat(150), "x".repeat(101)), []);
});

test("paragraph excerpts preserve internal newlines and spaces without adjacent paragraphs", async () => {
  const { noteParagraphs } = await import("../src/lib/alo-note-list");
  assert.deepEqual(noteParagraphs("  Erster\nZeile\n\nZweiter\r\nZeile  \r\n\r\n  "), [
    "  Erster\nZeile",
    "Zweiter\r\nZeile  ",
  ]);
});
