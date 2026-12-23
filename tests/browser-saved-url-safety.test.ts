import assert from "node:assert/strict";
import test from "node:test";
import {
  addBookmark,
  addToReadingList,
  emptyBrowserExtras,
  normalizeBrowserExtras,
  setBrowserStartUrl,
  MAX_BROWSER_START_URL,
  MAX_BROWSER_ITEM_URL,
} from "../src/lib/browser-extras.ts";

test("saved browser URLs reject credentials, invalid protocols, control characters and oversized links", () => {
  const store = emptyBrowserExtras();
  for (const url of [
    "https://user:example@example.test",
    "javascript:alert(1)",
    "https://exa\nmple.test",
    "https://example.test/" + "a".repeat(MAX_BROWSER_ITEM_URL),
  ]) {
    assert.equal(typeof addBookmark(store, url, "Test", "1"), "string");
    assert.equal(typeof addToReadingList(store, url, "Test", "1"), "string");
    assert.equal(typeof setBrowserStartUrl(store, url), "string");
    const result = normalizeBrowserExtras({
      bookmarks: [{ id: "1", url, title: "Test", addedAt: "" }],
      readingList: [{ id: "1", url, title: "Test", addedAt: "" }],
      startUrl: url,
    });
    assert.deepEqual(result, store);
  }
  const long = "https://example.test/" + "a".repeat(MAX_BROWSER_START_URL);
  assert.equal(typeof setBrowserStartUrl(store, long), "string");
  assert.equal(normalizeBrowserExtras({ startUrl: long }).startUrl, undefined);
  const good = "https://example.test/article?q=one#chapter";
  assert.deepEqual(setBrowserStartUrl(store, good), { ...store, startUrl: good });
  assert.equal(typeof addBookmark(store, good, "Test", "1"), "object");
  assert.deepEqual(setBrowserStartUrl({ ...store, startUrl: good }, ""), store);
});
