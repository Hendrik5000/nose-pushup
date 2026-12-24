import { classifyMarketplaceChatIntent } from "../src/lib/marketplace-chat-intent";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateMarketplaceResult,
  parseCalculatorExpression,
  parseCalculatorNumber,
} from "../src/lib/marketplace-calculator";
import {
  parseMarketplaceMiraManifestReply,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import { reviewMarketplaceDraft } from "../src/lib/marketplace-draft-quality";
import { describeMarketplaceFunctionality } from "../src/lib/marketplace-runtime";
const expression = {
  op: "divide",
  args: [{ input: "distance" }, { op: "divide", args: [{ input: "minutes" }, { value: 60 }] }],
};
test("custom expression calculates from decimal input, missing input and divide-by-zero are null", () => {
  const valid = parseCalculatorExpression(expression, ["distance", "minutes"]);
  assert.equal(calculateMarketplaceResult(valid, { distance: 24, minutes: 90 }), 16);
  assert.equal(calculateMarketplaceResult(valid, { distance: 24, minutes: 0 }), null);
  assert.equal(calculateMarketplaceResult(valid, { distance: null, minutes: 90 }), null);
  assert.equal(parseCalculatorNumber(" -1,25 "), -1.25);
  assert.equal(parseCalculatorNumber(".5"), 0.5);
  for (const bad of ["", "1.000,25", "NaN", "1e3", "0x40", "1000000001", "12kg"])
    assert.equal(parseCalculatorNumber(bad), null);
});
test("rejects unknown variables, instructions, unsafe complexity and nonfinite numbers", () => {
  let deep: unknown = { value: 1 };
  for (let i = 0; i < 6; i++) deep = { op: "add", args: [deep, { value: 1 }] };
  for (const value of [
    deep,
    { input: "unknown" },
    { value: Infinity },
    { op: "eval", args: [{ value: 1 }, { value: 2 }] },
    { input: "distance", script: "foo" },
    { value: 1e10 },
  ])
    assert.throws(() => parseCalculatorExpression(value, ["distance", "minutes"]));
  assert.equal(
    calculateMarketplaceResult(
      parseCalculatorExpression({ op: "multiply", args: [{ value: 1e9 }, { value: 1e9 }] }, []),
      {},
    ),
    null,
  );
});
const block = {
  type: "calculator",
  title: "Reisetempo",
  instructions: "Strecke und Zeit eingeben.",
  inputs: [
    { id: "distance", label: "Strecke", unit: "km" },
    { id: "minutes", label: "Dauer", unit: "min" },
  ],
  results: [{ label: "Tempo", unit: "km/h", expression }],
};
const app = {
  schemaVersion: 3,
  name: "Tempo",
  description: "Rechnet die Durchschnittsgeschwindigkeit aus.",
  icon: "hub",
  blocks: [block],
};
test("validated manifest is actually interactive, immutable and bounded", () => {
  const parsed = parseMarketplaceMiraManifestReply(JSON.stringify(app));
  assert.equal(parsed.blocks[0].type, "calculator");
  assert.equal(reviewMarketplaceDraft(parsed).localInteractions, 1);
  assert.equal(describeMarketplaceFunctionality(parsed).label, "Interaktiver Rechner");
  if (parsed.blocks[0].type === "calculator") {
    assert.ok(Object.isFrozen(parsed.blocks[0].results[0].expression));
    assert.equal(parsed.blocks[0].results[0].decimals, 2);
    assert.deepEqual(validateMarketplaceAuthoredManifest(parsed), parsed);
  }
  for (const candidate of [
    { ...block, inputs: [block.inputs[0], block.inputs[0]] },
    { ...block, inputs: [{ id: "constructor", label: "x", unit: "" }] },
    { ...block, results: [] },
    { ...block, results: [{ ...block.results[0], decimals: null }] },
    { ...block, results: [{ ...block.results[0], decimals: 7 }] },
    { ...block, html: "<script>" },
  ])
    assert.throws(() => validateMarketplaceAuthoredManifest({ ...app, blocks: [candidate] }));
});

test("direct custom product requests reach the app studio without misrouting ordinary calculations", () => {
  for (const request of [
    "Erstelle mir einen Tourenrechner",
    "Baue mir ein Strategiespiel",
    "Entwickle ein Memory",
    "Programmiere ein Labyrinth",
    "Erstelle einen Umrechner",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), "create");
    assert.equal(classifyMarketplaceChatIntent(request, true, "Alte App"), "create");
  }
  for (const request of [
    "Berechne mein Tempo",
    "Was ist ein Tourenrechner?",
    "Erstelle keinen Tourenrechner",
    "Kaufe einen Rechner",
    "Erstelle mir einen Tourenrechner nicht",
    "Wie funktioniert ein Labyrinth?",
  ]) {
    assert.equal(classifyMarketplaceChatIntent(request), null);
  }
});
