import assert from "node:assert/strict";
import test from "node:test";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers.ts";
import { answerMiraStrengthCommand } from "../src/lib/mira-strength-operation.ts";

test("shared strength parser preserves Web replies and metric visuals", () => {
  const max = answerMiraLocalTool("1RM 100 kg x 5");
  assert.deepEqual(max, {
    reply: "Geschätztes 1RM: 116,67 kg. Epley-Schätzung, kein tatsächlich gemessener Bestwert.",
    visual: {
      type: "metricGrid",
      schemaVersion: 1,
      title: "Maximalkraft",
      items: [
        {
          label: "Geschätztes 1RM",
          value: "116,67 kg",
          detail: "Epley-Schätzung, kein tatsächlich gemessener Bestwert.",
        },
        { label: "Quelle", value: "Alo-Werkzeug" },
      ],
    },
  });
  const plates = answerMiraLocalTool("Hantelscheiben: 71 kg mit 20 kg Stange");
  assert.deepEqual(plates, {
    reply: "Pro Seite: 25 kg. Gesamtgewicht: 70 kg. Differenz: 1 kg.",
    visual: {
      type: "metricGrid",
      schemaVersion: 1,
      title: "Hantelscheiben",
      items: [
        { label: "Pro Seite", value: "1 Scheiben" },
        { label: "Gesamtgewicht", value: "70 kg" },
        { label: "Differenz zum Ziel", value: "1 kg" },
      ],
    },
  });
  for (const command of [
    "1RM 100 kg x 5",
    "Maximalkraft .5 kg mit 1",
    "1RM 1000 kg x 12",
    "Scheiben 20 kg mit 20 kg Stange",
  ])
    assert.deepEqual(answerMiraLocalTool(command), answerMiraStrengthCommand(command));
});

test("explicit invalid strength commands remain local without affecting other Web tools", () => {
  for (const command of [
    "1RM 0 kg x 5",
    "1RM 1001 kg x 12",
    "1RM 100 kg x 13",
    "1RM: " + "1".repeat(2001),
    "Hantelscheiben: 10 kg mit 20 kg Stange",
    "Hantelscheiben: 70 kg mit -20 kg Stange",
    "Hantelscheiben: 1001 kg mit 20 kg Stange",
  ]) {
    const local = answerMiraLocalTool(command);
    assert.ok(local);
    assert.equal(local.visual, undefined);
    assert.match(local.reply, /Bitte/);
  }
  assert.equal(answerMiraStrengthCommand("Wie verbessere ich meine Maximalkraft?"), null);
  assert.match(answerMiraLocalTool("Aufwärmen für Liegestütze")?.reply ?? "", /Aufwärmen/);
  assert.match(answerMiraLocalTool("Berechne 17 * 24")?.reply ?? "", /408/);
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte; 2:00, 45, 122")?.reply ?? "",
    /4:47/,
  );
});
