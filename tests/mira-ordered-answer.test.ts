import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { miraCodeLanguageLabel, parseMiraAnswer } from "../src/lib/mira-answer-markdown";

test("a resumed answer keeps its first explicit list number", () => {
  assert.deepEqual(parseMiraAnswer("Weiter geht's.\n\n4. Öffnen\n5. Speichern"), [
    { type: "paragraph", text: "Weiter geht's." },
    { type: "list", ordered: true, items: ["Öffnen", "Speichern"], start: 4 },
  ]);
});

test("zero is supported while normal and unbounded numbers do not add a start", () => {
  assert.deepEqual(parseMiraAnswer("0) Optional\n1) Normal"), [
    { type: "list", ordered: true, items: ["Optional", "Normal"], start: 0 },
  ]);
  assert.deepEqual(parseMiraAnswer("1. Eins\n1. Zwei\n- Stichpunkt"), [
    { type: "list", ordered: true, items: ["Eins", "Zwei"] },
    { type: "list", ordered: false, items: ["Stichpunkt"] },
  ]);
  assert.deepEqual(parseMiraAnswer("9007199254740993. Sehr groß"), [
    { type: "list", ordered: true, items: ["Sehr groß"] },
  ]);
});

test("the ordered list takes the semantic HTML start attribute, including zero", () => {
  const view = readFileSync(
    new URL("../src/components/mira/MiraAnswerText.tsx", import.meta.url),
    "utf8",
  );
  assert.match(view, /block\.ordered && block\.start !== undefined \? \{ start: block\.start \}/);
});

test("known code fences have human-readable labels; unknown and empty labels remain hidden", () => {
  assert.equal(miraCodeLanguageLabel("BASH"), "Bash");
  assert.equal(miraCodeLanguageLabel("ts"), "TypeScript");
  assert.equal(miraCodeLanguageLabel(""), undefined);
  assert.equal(miraCodeLanguageLabel("made-up"), undefined);
  assert.equal(miraCodeLanguageLabel("constructor"), undefined);
  assert.deepEqual(parseMiraAnswer("```bash\necho ok\n```"), [
    { type: "code", language: "bash", text: "echo ok" },
  ]);
});
