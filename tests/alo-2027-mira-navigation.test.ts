import assert from "node:assert/strict";
import test from "node:test";
import { describePointerStep, planMiraPointerSteps } from "../src/lib/mira-computer-use.ts";
test("natural possessive and polite commands resolve the exact official app", () => {
  for (const phrase of [
    "Öffne mein Training",
    "Kannst du bitte mein Training öffnen?",
    "Please open my training",
    "Geh zur Training-App",
  ]) {
    assert.deepEqual(
      planMiraPointerSteps(phrase),
      [{ kind: "open", label: "Training", route: "/training" }],
      phrase,
    );
  }
});
test("negative navigation never becomes a click fallback", () => {
  for (const phrase of [
    "Öffne nicht Training",
    "Kannst du bitte nicht Training öffnen?",
    "Open not Training",
    "Klicke nicht auf Training",
    "Öffne keinen Browser",
  ]) {
    assert.deepEqual(planMiraPointerSteps(phrase), [], phrase);
  }
});
test("ambiguous app route is explicit rather than choosing an arbitrary destination", () => {
  const steps = planMiraPointerSteps("Öffne Training oder Nexus");
  assert.equal(steps[0].kind, "unresolved");
  if (steps[0].kind === "unresolved") {
    assert.equal(steps[0].reason, "ambiguous_route");
    assert.match(describePointerStep(steps[0]), /mehrere Alo-Bereiche/);
  }
  assert.deepEqual(planMiraPointerSteps("Öffne Battle-Liga"), [
    { kind: "open", label: "Battle-Liga", route: "/battle-league" },
  ]);
});
