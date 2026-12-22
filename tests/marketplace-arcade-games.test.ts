import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validateMarketplaceAuthoredManifest,
  parseMarketplaceMiraManifestReply,
  buildMarketplaceMiraSystemInstructions,
} from "../src/lib/marketplace-authoring";
import { reviewMarketplaceDraft } from "../src/lib/marketplace-draft-quality";
import { describeMarketplaceFunctionality } from "../src/lib/marketplace-runtime";

const base = {
  schemaVersion: 3,
  name: "Sternensuche",
  description: "Finde alle Planetenpaare.",
  icon: "game",
};
const memory = {
  type: "memory-game",
  title: "Orbit",
  instructions: "Finde passende Planeten.",
  theme: "space",
  pairs: ["Mars", "Venus", "Erde", "Jupiter"],
};
const reflex = {
  type: "reflex-game",
  title: "Korallenfang",
  instructions: "Fange die leuchtenden Fische.",
  theme: "ocean",
  target: "Fisch",
  seconds: 10,
  size: 3,
};

test("different custom model manifests become real local arcade blocks", () => {
  for (const block of [memory, reflex]) {
    const manifest = parseMarketplaceMiraManifestReply(
      JSON.stringify({ ...base, blocks: [block] }),
    );
    assert.deepEqual(manifest.blocks, [block]);
    assert.equal(reviewMarketplaceDraft(manifest).localInteractions, 1);
    assert.equal(describeMarketplaceFunctionality(manifest).label, "Individuelles Mini-Spiel");
    assert.ok(Object.isFrozen(manifest.blocks[0]));
  }
});
test("unsafe fields, invalid theme, duplicate pairs and unsupported schema are rejected", () => {
  for (const block of [
    { ...memory, theme: "https://bad.invalid/x" },
    { ...memory, pairs: ["Mars", "Mars", "Erde"] },
    { ...reflex, seconds: 0 },
    { ...reflex, size: 50 },
    { ...memory, script: "alert(1)" },
    { ...memory, pairs: ["<script>", "Mars", "Erde"] },
  ]) {
    assert.throws(() => validateMarketplaceAuthoredManifest({ ...base, blocks: [block] }));
  }
  assert.throws(() =>
    validateMarketplaceAuthoredManifest({
      ...base,
      schemaVersion: 1,
      blocks: [memory, { type: "action", label: "Training", actionId: "route:/programs" }],
    }),
  );
});
test("authoring prompt explains gameplay rather than turning every request into a quiz", () => {
  const prompt = buildMarketplaceMiraSystemInstructions();
  assert.match(prompt, /memory-game/);
  assert.match(prompt, /reflex-game/);
  assert.match(prompt, /Erstelle nicht automatisch ein Quiz/);
  assert.match(prompt, /Erfinde keine anderen Engines, Physik, 3D oder Multiplayer/);
});
