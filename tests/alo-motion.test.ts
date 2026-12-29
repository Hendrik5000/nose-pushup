import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { prefersReducedMotion, scrollMotion } from "../src/lib/alo-motion";

function on(page: { system: boolean; alo?: string }, check: () => void) {
  const scope = globalThis as Record<string, unknown>;
  const before = [scope.window, scope.document];
  scope.window = { matchMedia: () => ({ matches: page.system }) };
  scope.document = { documentElement: { dataset: page.alo ? { aloMotion: page.alo } : {} } };
  try {
    check();
  } finally {
    [scope.window, scope.document] = before;
  }
}

test("the system setting and Alo's own switch both calm movement", () => {
  on({ system: false }, () => {
    assert.equal(prefersReducedMotion(), false);
    assert.equal(scrollMotion(), "smooth");
  });
  for (const page of [{ system: true }, { system: false, alo: "reduced" }])
    on(page, () => {
      assert.equal(prefersReducedMotion(), true);
      assert.equal(scrollMotion(), "instant");
    });
});

test("no part of Alo asks only the system or always scrolls smoothly", () => {
  const src = new URL("../src/", import.meta.url);
  const found = (readdirSync(src, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file) && file !== "lib/alo-motion.ts")
    .filter((file) => {
      const text = readFileSync(new URL(file, src), "utf8");
      return (
        /matchMedia\??\.?\(\s*"\(prefers-reduced-motion: reduce\)",?\s*\)\??\.matches/.test(text) ||
        /behavior: "smooth"/.test(text)
      );
    });
  assert.deepEqual(found, []);
});
