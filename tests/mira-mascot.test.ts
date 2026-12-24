import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync(
  new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
  "utf8",
);
const mascot = readFileSync(
  new URL("../src/components/mira/MiraMascot.tsx", import.meta.url),
  "utf8",
);
const css = readFileSync(new URL("../src/mira-mascot.css", import.meta.url), "utf8");

test("mascot is original scalable inline artwork, decorative and independent of remote assets", () => {
  assert.match(mascot, /viewBox="0 0 42 52"/);
  assert.match(mascot, /aria-hidden="true"/);
  assert.match(mascot, /focusable="false"/);
  assert.match(mascot, /shapeRendering="crispEdges"/);
  assert.doesNotMatch(mascot, /<image|href=|fetch\(|<script/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /@media \(max-height: 560px\)/);
  assert.match(css, /pointer-events: none/);
});

test("mascot appears only in three empty Mira welcome layouts, not repeated in messages", () => {
  assert.equal((page.match(/<MiraMascot \/>/g) ?? []).length, 3);
  assert.match(page, /messages\.length === 0[\s\S]*?<MiraMascot \/>/);
  assert.doesNotMatch(page, /mira-chat-welcome-mark[\s\S]*?<MiraMascot \/>/);
  const maps = page.split("{displayMessages.map");
  assert.doesNotMatch(maps[2] ?? "", /<MiraMascot/);
});
