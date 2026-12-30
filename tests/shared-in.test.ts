import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  SHARED_IN_KEY,
  SHARED_IN_LIMIT,
  readSharedIn,
  joinSharedIn,
  keepSharedIn,
  sharedInHost,
  sharedInMessage,
  sharedInTask,
} from "../src/lib/shared-in.ts";
import { receiveSharedIn } from "../src/lib/shared-in-page.ts";
import { scopedUndo } from "../src/lib/undo-scope.ts";
import { aloManifestForCookie } from "../src/lib/alo-launcher-shortcuts.ts";

const link = "https://example.org/rezept";

test("title, text and link of another app become one text without repeats", () => {
  assert.deepEqual(joinSharedIn("Rezept", `Schau: ${link}`, link), {
    title: "Rezept",
    text: `Schau: ${link}`,
    cut: false,
  });
  assert.equal(joinSharedIn("Rezept", "Lecker", link).text, `Lecker\n${link}`);
  assert.equal(joinSharedIn("", "Erste Zeile\nZweite", "").title, "Erste Zeile");
  assert.equal(joinSharedIn("Nur Titel", "", "").text, "Nur Titel");
  assert.equal(joinSharedIn(" ", " ", "").text, "");
  const long = joinSharedIn("", "a".repeat(SHARED_IN_LIMIT + 5), "");
  assert.equal(long.text.length, SHARED_IN_LIMIT);
  assert.equal(long.cut, true);
  assert.equal(sharedInMessage(joinSharedIn("Rezept", link, "")), `Rezept\n${link}`);
  assert.equal(sharedInMessage(joinSharedIn("", link, "")), link);
  assert.equal(sharedInTask(joinSharedIn("Rezept", "", link)), `Rezept ${link}`);
  assert.equal(sharedInTask(joinSharedIn("", link, "")), link);
  assert.equal(sharedInTask(joinSharedIn("Milch", "Milch holen", "")), "Milch");
});

test("the share form keeps its text out of the address and cannot break out of the page", async () => {
  const text = `</script><script>böse()</script> & "Zitat" \u2028`;
  const response = await receiveSharedIn(
    new Request("https://alo.invalid/shared", {
      method: "POST",
      body: new URLSearchParams({ title: "Titel", text }),
    }),
  );
  const html = await response.text();
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(html.match(/<script>/g)?.length, 1);
  const kept = new Map<string, string>();
  const went: string[] = [];
  runInNewContext(/<script>(.*)<\/script>/s.exec(html)![1], {
    sessionStorage: { setItem: (key: string, value: string) => kept.set(key, value) },
    location: { replace: (to: string) => went.push(to) },
  });
  assert.deepEqual(went, ["/shared"]);
  assert.deepEqual(JSON.parse(kept.get(SHARED_IN_KEY)!), {
    title: "Titel",
    text: text.trim(),
    cut: false,
  });
});

test("the page says where a link leads and takes over pasted text like shared text", () => {
  assert.equal(sharedInHost(joinSharedIn("", `Schau: ${link}?a=1`, "")), "example.org");
  assert.equal(sharedInHost(joinSharedIn("", "https://www.example.org", "")), "example.org");
  assert.equal(sharedInHost(joinSharedIn("", "Nur Text", "")), "");
  assert.equal(sharedInHost(joinSharedIn("", "https://%", "")), "");
  assert.equal(keepSharedIn("", "Text"), null);
  assert.equal(keepSharedIn("owner-a", "  "), null);
  // Without a window to store it in, the text still reaches the page.
  assert.equal(keepSharedIn("owner-a", "Milch\nBrot")?.title, "Milch");
});

test("Alo stands in the share sheet and posts to its own page", () => {
  const { share_target: target } = aloManifestForCookie("");
  assert.equal(target.action, "/shared");
  assert.equal(target.method, "POST");
  assert.match(
    readFileSync(new URL("../src/server.ts", import.meta.url), "utf8"),
    /pathname === "\/shared" && request\.method === "POST"/,
  );
});

test("a pending share is bound to the first account, never exposed after switching accounts", () => {
  const before = globalThis.window;
  const kept = new Map<string, string>([
    [SHARED_IN_KEY, JSON.stringify({ title: "Private", text: "Anna's private link", cut: false })],
  ]);
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      sessionStorage: {
        getItem: (k: string) => kept.get(k) ?? null,
        setItem: (k: string, v: string) => kept.set(k, v),
        removeItem: (k: string) => kept.delete(k),
      },
    },
  });
  try {
    assert.equal(readSharedIn("anna")?.text, "Anna's private link");
    assert.equal(readSharedIn("anna")?.text, "Anna's private link");
    assert.equal(readSharedIn("ben"), null);
    assert.equal(kept.has(SHARED_IN_KEY), false);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: before });
  }
});

test("overlarge streamed bodies without a length are rejected before consuming the complete input", async () => {
  let pulls = 0;
  let cancelled = false;
  const chunk = new TextEncoder().encode("x".repeat(80_000));
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      if (pulls > 8) controller.close();
      else controller.enqueue(chunk);
    },
    cancel() {
      cancelled = true;
    },
  });
  const response = await receiveSharedIn(
    new Request("https://alo.invalid/shared", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      duplex: "half",
    } as RequestInit),
  );
  assert.equal(response.status, 413);
  assert.ok(pulls < 8);
  assert.equal(cancelled, true);
});

test("undo can only modify the original account epoch, at most once", () => {
  let scope: { owner: string | null; epoch: number } = { owner: "anna", epoch: 1 };
  const current = () => scope;
  let changed = 0;
  const stale = scopedUndo(scope, current, () => changed++);
  scope = { owner: "ben", epoch: 2 };
  assert.throws(stale, /Konto gewechselt/);
  scope = { owner: "anna", epoch: 3 };
  assert.throws(stale, /Konto gewechselt/);
  assert.equal(changed, 0);
  const valid = scopedUndo(scope, current, () => changed++);
  valid();
  valid();
  assert.equal(changed, 1);
});

test("non-form shares are not accepted; empty shares remove the previous pending payload", async () => {
  const bad = await receiveSharedIn(
    new Request("https://alo.invalid/shared", { method: "POST", body: "not a form" }),
  );
  assert.equal(bad.status, 415);
  const res = await receiveSharedIn(
    new Request("https://alo.invalid/shared", { method: "POST", body: new URLSearchParams() }),
  );
  const html = await res.text();
  const kept = new Map([[SHARED_IN_KEY, "old private draft"]]);
  runInNewContext(/<script>(.*)<\/script>/s.exec(html)![1], {
    sessionStorage: { removeItem: (key: string) => kept.delete(key) },
    location: { replace: () => {} },
  });
  assert.equal(kept.has(SHARED_IN_KEY), false);
});
