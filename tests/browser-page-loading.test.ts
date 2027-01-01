import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBrowserPageInParallel } from "../src/lib/browser-page-loading";
import {
  addBookmark,
  clearBrowserVisits,
  createBrowserVisitCommit,
  emptyBrowserExtras,
  setBrowserVisitsOff,
} from "../src/lib/browser-extras";

test("publishes the web view before the slower reader request completes", async () => {
  const events: string[] = [];
  let finishReader!: (value: string) => void;

  const loading = loadBrowserPageInParallel(
    async () => "<html>ready</html>",
    () =>
      new Promise<string>((resolve) => {
        finishReader = resolve;
      }),
    () => events.push("html"),
    () => events.push("reader"),
  );

  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ["html"]);

  finishReader("reader text");
  assert.deepEqual(await loading, { html: "<html>ready</html>", reader: "reader text" });
  assert.deepEqual(events, ["html", "reader"]);
});

test("publishes reader text immediately when it is the first available result", async () => {
  const events: string[] = [];
  let finishHtml!: (value: string) => void;

  const loading = loadBrowserPageInParallel(
    () =>
      new Promise<string>((resolve) => {
        finishHtml = resolve;
      }),
    async () => "reader text",
    () => events.push("html"),
    () => events.push("reader"),
  );

  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ["reader"]);

  finishHtml("<html>ready</html>");
  assert.deepEqual(await loading, { html: "<html>ready</html>", reader: "reader text" });
  assert.deepEqual(events, ["reader", "html"]);
});

test("the first real preview commits history before a slow reader, then stale navigation writes nothing", async () => {
  let active = true;
  let store = emptyBrowserExtras();
  const url = "https://example.org/zwei";
  const commit = createBrowserVisitCommit(url, "example.org", true, () => active);
  const added = addBookmark(store, url, "example.org", "bookmark");
  assert.notEqual(typeof added, "string");
  if (typeof added === "string") throw new Error(added);
  store = added;
  let finishReader!: (value: string) => void;
  const loading = loadBrowserPageInParallel(
    async () => "<html>ready</html>",
    () =>
      new Promise<string>((resolve) => {
        finishReader = resolve;
      }),
    () => {
      store = commit(store, "Zweite Seite");
    },
    () => {
      store = commit(store, "Later");
    },
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(store.visits?.[0]?.value, url);
  assert.equal(store.visits?.[0]?.count, 1);
  assert.equal(store.bookmarks[0].title, "Zweite Seite");
  active = false;
  const previous = store;
  finishReader("late reader");
  await loading;
  assert.equal(store, previous);
});

test("reader-first HTML/final completion doesn't duplicate or resurrect cleared or disabled history", () => {
  const url = "https://example.org/";
  const commit = createBrowserVisitCommit(url, "example.org", true, () => true);
  let store = commit(emptyBrowserExtras(), "Reader");
  assert.equal(store.visits?.[0]?.count, 1);
  const duplicate = commit(store, "HTML");
  assert.equal(duplicate, store);
  store = clearBrowserVisits(duplicate);
  assert.equal(commit(store, "Final").visits, undefined);
  const disabled = createBrowserVisitCommit(url, "example.org", true, () => true);
  store = setBrowserVisitsOff(store, true);
  assert.equal(disabled(store, "HTML").visits, undefined);
  store = setBrowserVisitsOff(store, false);
  assert.equal(disabled(store, "Final").visits, undefined);
});

test("restored tabs and private links cannot create history; returning to a place counts a new visit", () => {
  const url = "https://example.org/";
  const restored = createBrowserVisitCommit(url, "example.org", false, () => true);
  assert.equal(restored(emptyBrowserExtras(), "Example").visits, undefined);
  const address = "https://example.org/reset?token=private";
  const privateLink = createBrowserVisitCommit(address, "example.org", true, () => true);
  assert.equal(privateLink(emptyBrowserExtras(), "Private").visits, undefined);
  const first = createBrowserVisitCommit(url, "example.org", true, () => true);
  const next = createBrowserVisitCommit(url, "example.org", true, () => true);
  const store = next(first(emptyBrowserExtras(), "Example"), "Example");
  assert.equal(store.visits?.[0]?.count, 2);
});
