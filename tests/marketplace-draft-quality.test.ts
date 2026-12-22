import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewMarketplaceDraft } from "../src/lib/marketplace-draft-quality";
import type { MarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring";

const base = { schemaVersion: 3, name: "Test", description: "Test-App", icon: "hub" } as const;

test("static output is not presented as an interactive workflow", () => {
  const result = reviewMarketplaceDraft({ ...base, blocks: [{ type: "paragraph", text: "Info" }] });
  assert.equal(result.localInteractions, 0);
  assert.match(result.warnings[0], /Nur statischer Inhalt/);
});

test("repeated questions and predictable correct positions are flagged without changing the app", () => {
  const manifest: MarketplaceAuthoredManifest = {
    ...base,
    blocks: [],
    game: {
      type: "quiz",
      title: "Test",
      instructions: "Wähle die richtige Antwort.",
      completionMessage: "Fertig.",
      questions: [
        { prompt: "Frage 1", choices: ["A", "B"], correctIndex: 0 },
        { prompt: " FRAGE 1 ", choices: ["C", "D"], correctIndex: 0 },
        { prompt: "Frage 3", choices: ["E", "F"], correctIndex: 0 },
      ],
    },
  };
  const before = JSON.stringify(manifest);
  const result = reviewMarketplaceDraft(manifest);
  assert.equal(result.localInteractions, 1);
  assert.equal(result.warnings.length, 2);
  assert.equal(JSON.stringify(manifest), before);
});

test("a real checklist is counted as a local function", () => {
  const result = reviewMarketplaceDraft({
    ...base,
    blocks: [{ type: "checklist", title: "Packliste", items: ["Ladekabel", "Ausweis"] }],
  });
  assert.deepEqual(result, { localInteractions: 1, links: 0, warnings: [] });
});
