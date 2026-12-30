import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const fog = read("components/alo/AloFog.tsx");
const horizon = read("components/alo/AloHorizon.tsx");
const scenes = read("components/alo/HorizonScenes.tsx");
const css = read("alo-horizon.css");

test("the horizon only decorates Mira's empty start view", () => {
  const page = read("components/mira/SuperAiPage.tsx");
  assert.match(
    page,
    /const showStartHorizon\s*=\s*sketchLayout\s*&&\s*!local\s*&&\s*messages\.length === 0\s*&&\s*!activePendingUserMessage;/,
  );
  assert.match(
    page,
    /<DesignView variant="classic">[\s\S]*?\{showStartHorizon && <AloHorizon \/>\}/,
  );
  assert.match(
    page,
    /<DesignView variant="sport">[\s\S]*?\{showStartHorizon && sportAiView === "chat" && <AloHorizon \/>\}/,
  );
  assert.equal(page.match(/<AloHorizon \/>/g)?.length, 2);
  assert.match(horizon, /className="alo-horizon" aria-hidden="true"/);
  assert.match(css, /\.alo-horizon \{[^}]*z-index: -1;[^}]*pointer-events: none;/s);
});

test("the agent and Alo Code have a picture of their own, and only behind an empty chat", () => {
  const chat = read("components/work/WorkChat.tsx");
  assert.match(chat, /\{empty && <AloHorizon>\{picture\}<\/AloHorizon>\}/);
  assert.match(read("components/mira-agent/MiraAgentPage.tsx"), /picture=\{<PeakLand \/>\}/);
  assert.match(read("components/alo-code/AloCodePage.tsx"), /picture=\{<CityLand \/>\}/);
});

test("the horizon loads nothing from other hosts", () => {
  for (const source of [fog, horizon, scenes, css])
    assert.doesNotMatch(source, /https?:\/\/|url\(["']?\//);
});

test("fog respects reduced motion, hidden pages and unmounting", () => {
  assert.match(fog, /prefers-reduced-motion: reduce/);
  assert.match(
    fog,
    /prefersReducedMotion\(\) || document\.documentElement\.dataset\.aloEffects === "reduced"/,
  );
  assert.match(
    fog,
    /if \(frame \|\| !onScreen \|\| document\.hidden \|\| prefersStillness\(\)\) return;/,
  );
  assert.match(fog, /cancelAnimationFrame\(frame\)/);
  assert.match(fog, /if \(!canvas \|\| !gl\) return;/);
});

test("maximum contrast keeps the plain surface", () => {
  assert.match(
    css,
    /html:is\(\[data-theme="contrast"\], \[data-alo-contrast\]\) \.alo-horizon \{\s*display: none;/,
  );
});

test("fog follows the colour scheme Alo's themes actually set", () => {
  assert.match(fog, /getComputedStyle\(element\)\.colorScheme/);
  assert.match(fog, /"data-theme", "data-theme-mode", "data-alo-motion"/);
  assert.doesNotMatch(fog, /classList/);
});
