import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
const css = readFileSync("src/components/alo/app-library.css", "utf8");

test("already pinned apps show a check and descriptive label rather than a misleading plus", () => {
  assert.match(page, /data-pinned=\{pins.includes\(app.id\) \|\| undefined\}/);
  assert.match(page, /pins.includes\(app.id\)\s*\? app.label \+ " ist bereits im Dock/);
  assert.match(
    page,
    /pins.includes\(app.id\) \? <Check aria-hidden="true" \/> : <Plus aria-hidden="true" \/>/,
  );
  // The signs belong to arranging the dock; the library itself only opens apps.
  assert.match(page, /\{editing && \(\s*<button\s+type="button"\s+aria-label=\{\s*pins/);
  assert.match(page, /setNotice\(app.label \+ " ist bereits im Dock."\);/);
  assert.match(page, /onPointerDown=\{\(e\) => grab\(e, app.id\)\}/);
  assert.match(page, /ALO_DOCK_LIMIT/);
});

test("desktop library uses more of the window, while small screens keep three signs a row", () => {
  assert.match(css, /@media \(min-width: 1024px\)/);
  assert.match(css, /max-width: 64rem !important/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /minmax\(min\(5\.1rem, 33%\), 1fr\)/);
  assert.match(css, /&\[data-pinned\] > button/);
  assert.match(css, /:focus-visible \{/);
  assert.match(page, /label: "Alo Sports"/);
  assert.match(page, /href: "\/sports"/);
});
