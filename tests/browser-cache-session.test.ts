import assert from "node:assert/strict";
import test from "node:test";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import {
  cacheBrowserPage,
  readCachedBrowserPage,
  clearBrowserPageCacheForTests,
  MAX_BROWSER_CACHE_ENTRIES,
  MAX_BROWSER_CACHE_CHARS,
  BROWSER_CACHE_TTL_MS,
  fetchBrowserPage,
  fetchFirstUsable,
  setBrowserFetchForTests,
} from "../src/lib/browser-fetch.ts";

test("browser cache rejects stale session writes, expires, and bounds memory", () => {
  setAloOwner("a");
  clearBrowserPageCacheForTests();
  const url = "https://example.test/a";
  try {
    const a = getAloOwnerEpoch();
    cacheBrowserPage(url, "private A", "A", a);
    assert.deepEqual(readCachedBrowserPage(url), {
      html: "private A",
      reader: "A",
    });
    setAloOwner("a");
    assert.equal(getAloOwnerEpoch(), a);
    setAloOwner("b");
    assert.equal(readCachedBrowserPage(url), undefined);
    cacheBrowserPage(url, "obsolete", "obsolete", a);
    assert.equal(readCachedBrowserPage(url), undefined);
    setAloOwner("a");
    assert.notEqual(getAloOwnerEpoch(), a);
    cacheBrowserPage(url, "obsolete", "obsolete", a);
    assert.equal(readCachedBrowserPage(url), undefined);
    for (let i = 0; i < MAX_BROWSER_CACHE_ENTRIES; i++)
      cacheBrowserPage("url" + i, "x", "y");
    assert.ok(readCachedBrowserPage("url0"));
    cacheBrowserPage("new", "x", "y");
    assert.ok(readCachedBrowserPage("url0"));
    assert.equal(readCachedBrowserPage("url1"), undefined);
    cacheBrowserPage("big", "x".repeat(MAX_BROWSER_CACHE_CHARS), "");
    assert.equal(readCachedBrowserPage("url0"), undefined);
    cacheBrowserPage("oversize", "x".repeat(MAX_BROWSER_CACHE_CHARS + 1), "");
    assert.equal(readCachedBrowserPage("oversize"), undefined);
    const original = Date.now;
    const start = Date.now();
    try {
      Date.now = () => start + BROWSER_CACHE_TTL_MS + 1;
      assert.equal(readCachedBrowserPage("big"), undefined);
    } finally {
      Date.now = original;
    }
  } finally {
    clearBrowserPageCacheForTests();
    setAloOwner(null);
  }
});

test("race forwards headers and aborts losers; hanging bodies time out", async () => {
  const loserSignals: AbortSignal[] = [];
  let receivedHeader: string | null = null;
  try {
    setBrowserFetchForTests((url, init) => {
      if (url === "slow") {
        if (init?.signal) loserSignals.push(init.signal);
        return new Promise<Response>(() => {});
      }
      receivedHeader = new Headers(init?.headers).get("accept");
      return Promise.resolve(new Response("usable content"));
    });
    assert.equal(
      await fetchFirstUsable(["slow", "fast"], {
        headers: { Accept: "text/plain" },
        timeoutMs: 100,
      }),
      "usable content",
    );
    assert.equal(receivedHeader, "text/plain");
    assert.equal(loserSignals[0]?.aborted, true);
    const hungSignals: AbortSignal[] = [];
    setBrowserFetchForTests((_url, init) => {
      if (init?.signal) hungSignals.push(init.signal);
      return Promise.resolve({
        ok: true,
        text: () => new Promise<string>(() => {}),
      } as Response);
    });
    await assert.rejects(
      fetchFirstUsable(["hung"], { timeoutMs: 20 }),
      /Zeitlimit/,
    );
    assert.equal(hungSignals[0]?.aborted, true);
  } finally {
    setBrowserFetchForTests();
  }
});

test("late full-page fetch cannot populate a new account session", async () => {
  setAloOwner("a");
  clearBrowserPageCacheForTests();
  const pending: Array<(response: Response) => void> = [];
  try {
    setBrowserFetchForTests(
      () => new Promise<Response>((resolve) => pending.push(resolve)),
    );
    const task = fetchBrowserPage("https://example.com/page");
    await Promise.resolve();
    assert.equal(pending.length, 4);
    setAloOwner("b");
    setAloOwner("a");
    pending.forEach((resolve) =>
      resolve(new Response("synthetic private page ".repeat(20))),
    );
    assert.deepEqual(await task, { html: "", reader: "" });
    assert.equal(readCachedBrowserPage("https://example.com/page"), undefined);
  } finally {
    setBrowserFetchForTests();
    clearBrowserPageCacheForTests();
    setAloOwner(null);
  }
});

test("private destinations cannot start background fetches or populate the page cache", async () => {
  setAloOwner("a");
  clearBrowserPageCacheForTests();
  let requests = 0;
  try {
    setBrowserFetchForTests(() => {
      requests++;
      return Promise.resolve(new Response("synthetic response"));
    });
    for (const url of [
      "https://example.test/page",
      "https://example.com/page?token=synthetic",
    ]) {
      assert.deepEqual(await fetchBrowserPage(url), { html: "", reader: "" });
      assert.equal(readCachedBrowserPage(url), undefined);
    }
    assert.equal(requests, 0);
  } finally {
    setBrowserFetchForTests();
    clearBrowserPageCacheForTests();
    setAloOwner(null);
  }
});
