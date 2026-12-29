import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  SHARED_IN_KEY,
  SHARED_IN_LIMIT,
  joinSharedIn,
  sharedInMessage,
  sharedInTask,
} from "../src/lib/shared-in.ts";
import { receiveSharedIn } from "../src/lib/shared-in-page.ts";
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

test("Alo stands in the share sheet and posts to its own page", () => {
  const { share_target: target } = aloManifestForCookie("");
  assert.equal(target.action, "/shared");
  assert.equal(target.method, "POST");
  assert.match(
    readFileSync(new URL("../src/server.ts", import.meta.url), "utf8"),
    /pathname === "\/shared" && request\.method === "POST"/,
  );
});
