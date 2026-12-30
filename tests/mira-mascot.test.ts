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
const softPets = readFileSync(
  new URL("../src/components/mira/SoftPets.tsx", import.meta.url),
  "utf8",
);
const css = readFileSync(new URL("../src/mira-mascot.css", import.meta.url), "utf8");

test("mascot is original scalable inline artwork, decorative and independent of remote assets", () => {
  assert.match(mascot, /viewBox=\{isSoftPet\(variant\) \? "0 0 126 156" : "0 0 42 52"\}/);
  assert.match(mascot, /aria-hidden="true"/);
  assert.match(mascot, /focusable="false"/);
  // The robots stay pixels, the animals are drawn smoothly.
  assert.match(mascot, /shapeRendering=\{isSoftPet\(variant\) \? undefined : "crispEdges"\}/);
  assert.doesNotMatch(mascot + softPets, /<image|href=|fetch\(|<script/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /@media \(max-height: 560px\)/);
  assert.match(css, /pointer-events: none/);
});

test("pet chooser is only in Mira settings, while both primary chat layouts display the passive companion", () => {
  const settings = readFileSync(
    new URL("../src/components/mira/MiraAppSettingsControls.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(page, /<MiraCompanionPicker|<MiraCompanionPanel|<MiraPetSettings/);
  assert.match(settings, /Alo Pets[\s\S]*?<MiraPetSettings userId=\{userId\}/);
  assert.equal((page.match(/<MiraCompanionHeader/g) ?? []).length, 2);
  assert.equal((page.match(/<MiraCompanionStatus/g) ?? []).length, 2);
  assert.match(page, /replyReady: messages\[messages\.length - 1\]\?\.role === "assistant"/);
});
