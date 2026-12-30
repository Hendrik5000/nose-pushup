import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CountUp } from "../src/components/alo/CountUp";
import { HealthDayRings } from "../src/components/health/HealthDayRings";
import { WaterGlass } from "../src/components/health/WaterGlass";

const rings = (steps: number | null, sleepMinutes: number | null, kcal: number | null = null) =>
  renderToStaticMarkup(createElement(HealthDayRings, { steps, sleepMinutes, kcal }));

test("only recorded values get a ring, and the numbers say the same", () => {
  assert.equal(rings(null, null), "");

  const onlySteps = rings(4000, null);
  assert.equal(onlySteps.match(/health-ring-value/g)?.length, 1);
  assert.match(onlySteps, /--share:50/);
  assert.match(onlySteps, /4\.000<\/span><\/strong><small>50 % von 8\.000/);
  assert.match(onlySteps, /Schlaf<\/span><strong>—<\/strong><small>Nicht erfasst/);

  // More than the goal closes the ring, the number stays honest.
  const both = rings(12_000, 360);
  assert.match(both, /--share:100/);
  assert.match(both, /150 %/);
  assert.match(both, /--share:75/);

  // Nobody set a goal for energy: a value, but no ring and no share.
  const energy = rings(null, null, 210);
  assert.doesNotMatch(energy, /health-ring-value/);
  assert.match(energy, /210 kcal<\/span><\/strong><\/li>/);
});

test("a counting number holds its final text from the start", () => {
  assert.equal(renderToStaticMarkup(createElement(CountUp, { value: 4200 })), "<span>4.200</span>");
});

test("the glass is never fuller than full", () => {
  assert.match(renderToStaticMarkup(createElement(WaterGlass, { share: 1.4 })), /--level:1"/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(WaterGlass, { share: 0 })), /drop/);
});

test("the new motion moves nothing but place, size and opacity, and only when it is wanted", () => {
  for (const file of [
    "../src/alo-motion.css",
    "../src/components/health/health-motion.css",
    "../src/components/health/health-days.css",
  ]) {
    const css = readFileSync(new URL(file, import.meta.url), "utf8");
    const [still, moving] = css.split("@media (prefers-reduced-motion: no-preference)");
    assert.doesNotMatch(still, /animation:/);
    assert.match(moving, /html:not\(\[data-alo-motion="reduced"\]\)/);
    assert.doesNotMatch(css, /infinite/);
    for (const [, frames] of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g))
      for (const [, property] of frames.matchAll(/^\s+([\w-]+):/gm))
        assert.match(property, /^(transform|opacity|stroke-dasharray)$/);
  }
});
