import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createKeyboardWatch, getUsableViewportHeight } from "../src/lib/viewport-height";

test("screen height follows a usable keyboard viewport, and never collapses on a zero measurement", () => {
  assert.equal(getUsableViewportHeight(411.5, 800), 411.5);
  assert.equal(getUsableViewportHeight(0, 800), 800);
  assert.equal(getUsableViewportHeight(undefined, 800), 800);
  assert.equal(getUsableViewportHeight(NaN, 800), 800);
  assert.equal(getUsableViewportHeight(0, 0), null);
  assert.equal(getUsableViewportHeight(undefined, Infinity), null);
  assert.equal(getUsableViewportHeight(600, 0), 600);
});

const phone = { width: 390, layout: 844, visible: 844, offset: 0, typing: false };

test("an Android keyboard shrinks the page itself, so nothing is covered", () => {
  const keyboard = createKeyboardWatch();
  assert.deepEqual(keyboard(phone), { open: false, covered: 0 });
  assert.deepEqual(keyboard({ ...phone, typing: true }), { open: false, covered: 0 });
  const small = { ...phone, layout: 500, visible: 500, typing: true };
  assert.deepEqual(keyboard(small), { open: true, covered: 0 });
  // Moving on to the next field keeps it open; closing it with the back key keeps the focus.
  assert.equal(keyboard(small).open, true);
  assert.equal(keyboard({ ...phone, typing: true }).open, false);
});

test("an iPhone keyboard lies over the page and says how much it covers", () => {
  const keyboard = createKeyboardWatch();
  keyboard(phone);
  const typing = { ...phone, typing: true, visible: 510 };
  assert.deepEqual(keyboard(typing), { open: true, covered: 334 });
  // The page has been pushed up, so less of its lower edge is hidden.
  assert.deepEqual(keyboard({ ...typing, offset: 200 }), { open: true, covered: 134 });
  assert.deepEqual(keyboard({ ...typing, offset: 400 }), { open: true, covered: 0 });
  assert.deepEqual(keyboard(phone), { open: false, covered: 0 });
});

test("a browser bar, a small window or a turned phone is not a keyboard", () => {
  const keyboard = createKeyboardWatch();
  keyboard(phone);
  const bar = { ...phone, layout: 788, visible: 788, typing: true };
  assert.equal(keyboard(bar).open, false);
  assert.equal(keyboard({ ...phone, layout: 400, visible: 400 }).open, false);
  // Without a field in use the small window is the new full height.
  assert.equal(keyboard({ ...phone, layout: 400, visible: 400, typing: true }).open, false);
  keyboard(phone);
  const turned = { width: 844, layout: 390, visible: 390, offset: 0, typing: true };
  assert.equal(keyboard(turned).open, false);
});

test("chat shell viewport clamps are gated by confirmed keyboard detection", () => {
  const css = readFileSync(new URL("../src/alo-mobile-shell.css", import.meta.url), "utf8");
  const selectors = [
    ...css.matchAll(
      /([^{}]+)\{\s*--alo-(?:mira-viewport-height|nexus-viewport-height|nexus-screen-height):\s*clamp\(/g,
    ),
  ].map((match) => match[1]);
  assert.equal(selectors.length, 3);
  for (const selector of selectors) {
    assert.match(selector, /html:root\[data-alo-keyboard\]/);
    assert.match(selector, /:focus/);
  }
});
