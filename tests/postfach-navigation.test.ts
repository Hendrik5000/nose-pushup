import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getMountedPostfachSections,
  samePostfachSections,
} from "../src/lib/postfach-navigation.ts";

const sections = (...ids: string[]) =>
  ({
    getElementById(id: string) {
      if (id === "postfach-add" && !ids.includes(id)) {
        // An identically named node elsewhere must not create a Postfach link.
        return { closest: () => null };
      }
      return ids.includes(id)
        ? { closest: (selector: string) => (selector === ".alo-postfach-page" ? {} : null) }
        : null;
    },
  }) as unknown as Pick<Document, "getElementById">;

test("section navigation tracks the currently rendered filter, including tasks alone", () => {
  assert.deepEqual(
    getMountedPostfachSections(
      sections("postfach-open", "postfach-reminders", "postfach-history", "postfach-add"),
    ),
    ["postfach-open", "postfach-reminders", "postfach-history", "postfach-add"],
  );
  assert.deepEqual(getMountedPostfachSections(sections("postfach-history")), ["postfach-history"]);
  assert.deepEqual(getMountedPostfachSections(sections("postfach-reminders")), [
    "postfach-reminders",
  ]);
  assert.deepEqual(getMountedPostfachSections(sections("postfach-open", "postfach-history")), [
    "postfach-open",
    "postfach-history",
  ]);
  assert.deepEqual(getMountedPostfachSections(sections()), []);
});

test("hidden headings and unrelated DOM nodes do not become navigation links", () => {
  const hidden = { getElementById: () => ({ closest: () => ({}) }) } as unknown as Pick<
    Document,
    "getElementById"
  >;
  assert.deepEqual(getMountedPostfachSections(hidden), []);
  assert.equal(samePostfachSections(["a"], ["a"]), true);
  assert.equal(samePostfachSections(["a"], ["b"]), false);
  assert.equal(samePostfachSections(["a"], []), false);
});

test("only Postfach navigation observes mounted headings, with cleanup and keyboard destinations", () => {
  const nav = readFileSync("src/components/TopNav.tsx", "utf8");
  const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
  assert.match(nav, /pathname !== "\/postfach"/);
  assert.match(nav, /new MutationObserver\(sync\)/);
  assert.match(nav, /observer\.disconnect\(\)/);
  assert.match(nav, /postfachSections\.includes\(item\.hash\)/);
  assert.match(nav, /"reminders", "Aufgaben", ClipboardList/);
  for (const id of ["postfach-open", "postfach-reminders", "postfach-history", "postfach-add"]) {
    assert.match(page, new RegExp('id="' + id + '"\\s+tabIndex=\\{-1\\}'));
  }
  assert.match(page, /<li id=\{id\} tabIndex=\{-1\}/);
});
