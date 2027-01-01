import assert from "node:assert/strict";
import test from "node:test";
import { openRouterFreeTextControls } from "../src/lib/openrouter-free-guard";

test("text-only Free provider requests explicitly constrain inference and optional paid add-ons", () => {
  const controls = openRouterFreeTextControls();
  assert.deepEqual(controls.provider.max_price, { prompt: 0, completion: 0, request: 0 });
  assert.deepEqual(controls.plugins, [
    { id: "web", enabled: false },
    { id: "file-parser", enabled: false },
    { id: "fusion", enabled: false },
  ]);
  assert(!("models" in controls));
  assert(!("tools" in controls));
  assert(!controls.plugins.some(({ id }) => ["moderation", "alignment", "armor"].includes(id)));
});

test("request controls cannot be changed for the next request by mutating a previous object", () => {
  const controls = openRouterFreeTextControls();
  controls.provider.max_price.prompt = 10;
  controls.plugins[0].enabled = true;
  const next = openRouterFreeTextControls();
  assert.equal(next.provider.max_price.prompt, 0);
  assert.equal(next.plugins[0].enabled, false);
});
