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

test("mascot pickers are available in welcome layouts and chat options, one status per layout", () => {
  assert.equal(
    (page.match(/<MiraCompanionPicker preference=\{mascotPreference\} \/>/g) ?? []).length,
    2,
  );
  assert.equal(
    (page.match(/<MiraCompanionPicker preference=\{mascotPreference\} compact \/>/g) ?? []).length,
    2,
  );
  assert.match(page, /messages\.length === 0[\s\S]*?<MiraCompanionPicker/);
  assert.doesNotMatch(page, /mira-chat-welcome-mark[\s\S]*?<MiraCompanionPicker/);
  const maps = page.split("{displayMessages.map");
  assert.doesNotMatch(maps[2] ?? "", /<MiraCompanionPicker/);
  assert.equal((page.match(/<MiraCompanionStatus/g) ?? []).length, 2);
  assert.equal((page.match(/<MiraCompanionHeader/g) ?? []).length, 2);
  assert.equal((page.match(/<MiraCompanionPanel/g) ?? []).length, 2);
  assert.match(page, /replyReady: messages\[messages\.length - 1\]\?\.role === "assistant"/);
});
