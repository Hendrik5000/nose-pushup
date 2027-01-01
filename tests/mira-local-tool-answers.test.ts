import assert from "node:assert/strict";
import test from "node:test";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers.ts";
import { validateMiraVisualAnswer } from "../src/lib/mira-visual-answer.ts";

test("Mira uses real shared calculator and conversion results, without a provider", () => {
  for (const [command, expected] of [
    ["Berechne 17 * 24", "408"],
    ["Was ist 2,5 km in m?", "2500 m"],
    ["1RM 100 kg x 5", "116,67 kg"],
    ["Hantelscheiben 100 kg mit 20 kg Stange", "25 + 15 kg"],
    ["Aufwärmen für Liegestütze", "200 Sekunden"],
    ["Rezept von 2 auf 4 Portionen:\n100 g Mehl\n2 Eier", "200 g Mehl"],
  ]) {
    const answer = answerMiraLocalTool(command);
    assert.ok(answer, command);
    assert.ok(answer.reply.includes(expected), command);
    if (answer.visual) assert.ok(validateMiraVisualAnswer(answer.visual), command);
  }
  assert.equal(answerMiraLocalTool("1/0"), null);
  assert.equal(answerMiraLocalTool("2 kg in km"), null);
  assert.equal(answerMiraLocalTool("Speichere 3 kg"), null);
  assert.match(answerMiraLocalTool("1RM 100 kg x 20")!.reply, /1 bis 12/);
});

test("recipe answers preserve unsupported quantities and explain the scaling boundary", () => {
  const answer = answerMiraLocalTool("Rezept von 2 auf 4 Portionen:\n1/2 TL Salz\n100 g Reis");
  assert.ok(answer?.reply.includes("1/2 TL Salz"));
  assert.ok(answer?.reply.includes("200 g Reis"));
  assert.ok(answer?.reply.includes("andere Angaben bleiben unverändert"));
  const excessive = answerMiraLocalTool(
    "Rezept von 1 auf 2 Portionen:\n" + "9".repeat(400) + " g Reis",
  );
  assert.match(excessive!.reply, /maximal 120 Zeichen/);
});
