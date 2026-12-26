import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const file = readFileSync("src/lib/alo-shortcut-edit.ts", "utf8");
const js = stripTypeScriptTypes(file).replace(/^export /gm, "");
const api = runInNewContext(
  js +
    "\n({ shortcutFormBody, unchangedShortcut, matchesShortcutTitle, copyShortcutDraft, matchesShortcutTarget });",
);
const record = {
  id: "action-a",
  kind: "shortcut",
  body: { title: "Alt", target: "today", prompt: "", future: "keep" },
  updatedAt: "2026-12-25T22:00:00Z",
  revision: 3,
  deleted: false,
  dirty: false,
};

test("editing preserves unrelated body fields and never reuses a prompt for non-Mira targets", () => {
  const body = api.shortcutFormBody(record.body, " Neu ", "search", "old private question");
  assert.equal(body.title, "Neu");
  assert.equal(body.target, "search");
  assert.equal(body.prompt, "");
  assert.equal(body.future, "keep");
  assert.equal(record.body.title, "Alt");
});

test("rejects invalid target, empty title and empty or oversized Mira prompt", () => {
  assert.equal(api.shortcutFormBody(undefined, "", "today", ""), null);
  assert.equal(api.shortcutFormBody(undefined, "A", "send", ""), null);
  assert.equal(api.shortcutFormBody(undefined, "A", "mira", " "), null);
  assert.equal(api.shortcutFormBody(undefined, "A", "mira", "x".repeat(10001)), null);
  assert.equal(api.shortcutFormBody(undefined, "A", "mira", " Frage ").prompt, "Frage");
});

test("existing drafts refuse updated, removed, conflicted or wrong records", () => {
  assert.equal(api.unchangedShortcut(record, { ...record }), true);
  for (const current of [
    undefined,
    { ...record, id: "action-b" },
    { ...record, revision: 4 },
    { ...record, deleted: true },
    { ...record, conflict: { revision: 4 } },
    { ...record, body: { ...record.body, title: "Remote" } },
  ]) {
    assert.equal(api.unchangedShortcut(record, current), false);
  }
});

test("search is accent insensitive and does not search the private Mira prompt", () => {
  assert.equal(api.matchesShortcutTitle("Übersicht", "ubersicht"), true);
  assert.equal(api.matchesShortcutTitle("Plan", "frage"), false);
  const component = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  assert.match(component, /matchesShortcutTitle\(r.body.title, search\)/);
  assert.match(component, /draftOwnerEpoch.current !== getAloOwnerEpoch\(\)/);
  assert.match(component, /putAlo\("shortcut", body, editing\?\.id, userId\)/);
  assert.match(component, /Mira-Prompts werden als Entwurf geöffnet/);
  assert.match(component, /\{formOpen && \(/);
});

test("owner-scoped component remounts drafts and keeps editor above search results", () => {
  const component = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  assert.match(component, /<Shortcuts\s+key=\{userId \+ ":" \+ getAloOwnerEpoch\(\)\}/);
  const shortcuts = component.slice(component.indexOf("function Shortcuts("));
  assert.ok(shortcuts.indexOf("{formOpen && (") < shortcuts.indexOf("visible.map"));
  assert.match(shortcuts, /editing \? "Änderung speichern" : "Schnellaktion anlegen"/);
  assert.match(shortcuts, /Mira-Entwurf/);
});

test("duplicate is an explicit unsaved draft and never copies a conflict or unrelated record metadata", () => {
  const original = {
    ...record,
    body: { title: "Question", target: "mira", prompt: "Draft only", future: "private metadata" },
  };
  const copy = api.copyShortcutDraft(original);
  assert.equal(copy.title, "Kopie von Question");
  assert.equal(copy.target, "mira");
  assert.equal(copy.prompt, "Draft only");
  assert.equal(Object.keys(copy).sort().join(","), "prompt,target,title");
  assert.equal(api.copyShortcutDraft({ ...original, conflict: { revision: 4 } }), null);
  assert.equal(api.copyShortcutDraft({ ...original, deleted: true }), null);
  const component = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  const block = component.slice(
    component.indexOf("const duplicate = (row: AloRecord)"),
    component.indexOf("const execute = (r: AloRecord)"),
  );
  assert.match(block, /openForm\(null\)/);
  assert.match(block, /Noch nicht gespeichert/);
  assert.doesNotMatch(block, /putAlo|removeAlo|navigate\(/);
  assert.match(component, /r.conflict \? \(/);
});

test("multi-word title search and target filtering combine without scanning private prompts", () => {
  assert.equal(api.matchesShortcutTitle("Große Übersicht", "ubersicht grosse"), true);
  assert.equal(api.matchesShortcutTitle("Große Übersicht", "ubersicht fehlt"), false);
  assert.equal(api.matchesShortcutTarget("mira", "mira"), true);
  assert.equal(api.matchesShortcutTarget("today", "mira"), false);
  assert.equal(api.matchesShortcutTarget("training", "all"), true);
  assert.equal(api.matchesShortcutTarget("future", "unknown"), true);
  assert.equal(api.matchesShortcutTarget(null, "unknown"), true);
  assert.equal(api.matchesShortcutTarget("mira", "unknown"), false);
  assert.equal(api.matchesShortcutTarget("future", "future"), false);
  const source = readFileSync("src/components/alo/AloWorkspace.tsx", "utf8");
  assert.match(
    source,
    /matchesShortcutTitle\(r.body.title, search\)\s*&&\s*matchesShortcutTarget\(r.body.target, targetFilter\)/,
  );
  assert.match(source, /setSearch\(""\);\s*setTargetFilter\("all"\);/);
  assert.match(source, /visible.length} von \${shortcuts.length/);
});
