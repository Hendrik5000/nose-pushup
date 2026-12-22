import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMiraVisualAnswer } from "../src/lib/mira-visual-answer";
import { parseAiResponse } from "../src/lib/ai-plan";

const donut = {
  type: "donutChart",
  schemaVersion: 1,
  title: "Testanteile",
  items: [
    { label: "A", value: 49.99 },
    { label: "B", value: 50.01 },
  ],
};
const steps = {
  type: "steps",
  schemaVersion: 1,
  title: "Testablauf",
  items: [{ label: "Vorbereiten", detail: "Material bereitlegen" }, { label: "Prüfen" }],
};
const table = {
  type: "comparisonTable",
  schemaVersion: 1,
  title: "Testvergleich",
  columns: ["A", "B"],
  rows: [{ label: "Merkmal", values: ["Vorhanden", "Unbekannt"] }],
};

test("validated rich visual forms round-trip through the actual reply parser", () => {
  for (const visual of [donut, steps, table]) {
    assert.deepEqual(validateMiraVisualAnswer(visual), visual);
    assert.deepEqual(parseAiResponse(JSON.stringify({ reply: "Testantwort", visual })), {
      reply: "Testantwort",
      plan: null,
      visual,
    });
  }
});

test("incomplete or invented-looking percentage schema is not silently normalized", () => {
  const invalidDonuts = [
    {
      ...donut,
      items: [
        { label: "A", value: 45 },
        { label: "B", value: 45 },
      ],
    },
    {
      ...donut,
      items: [
        { label: "A", value: 100.01 },
        { label: "B", value: -0.01 },
      ],
    },
    {
      ...donut,
      items: [
        { label: "A", value: 60 },
        { label: "a", value: 40 },
      ],
    },
    {
      ...donut,
      items: [
        { label: "A", value: 50, style: "url(https://evil.invalid)" },
        { label: "B", value: 50 },
      ],
    },
  ];
  for (const visual of invalidDonuts) {
    assert.equal(validateMiraVisualAnswer(visual), null);
    assert.deepEqual(parseAiResponse(JSON.stringify({ reply: "Text bleibt erhalten", visual })), {
      reply: "Text bleibt erhalten",
      plan: null,
    });
  }
});

test("steps and comparison reject unsupported executable content and mismatched cells", () => {
  for (const invalid of [
    { ...steps, items: [{ label: "<script>alert(1)</script>" }, { label: "B" }] },
    { ...steps, items: [{ label: "A" }, { label: "B", action: "delete" }] },
    { ...table, rows: [{ label: "Test", values: ["A"] }] },
    { ...table, rows: [{ label: "Test", values: ["A", "https://evil.invalid/"] }] },
    { ...table, columns: ["A", "A"] },
  ])
    assert.equal(validateMiraVisualAnswer(invalid), null);
});
