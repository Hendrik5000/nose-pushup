import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validateMarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring";
import { classifyMarketplaceChatIntent } from "../src/lib/marketplace-chat-intent";
import { buildLocalMiraAppTemplate } from "../src/lib/mira-local-app-template";
import {
  PLAYGROUND_IDEAS,
  PLAYGROUND_STEPS,
  PLAYGROUND_TEMPLATES,
  buildPlaygroundRequest,
  playgroundHighlightsOf,
  playgroundPartsOf,
  playgroundStepIndex,
  sketchPlaygroundParts,
  suggestPlaygroundRefinements,
} from "../src/lib/mira-playground";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const page = read("components/mira/SuperAiPage.tsx");
const playground = read("components/mira/MiraPlayground.tsx");
const stage = read("components/mira/MiraBuildStage.tsx");
const css = read("components/mira/mira-playground.css");

const tracker = validateMarketplaceAuthoredManifest({
  schemaVersion: 4,
  name: "Trink-Tracker",
  description: "Zählt Gläser Wasser.",
  icon: "today",
  blocks: [
    { type: "heading", text: "Trink-Tracker" },
    { type: "stats", items: [{ label: "Tagesziel", value: "8 Gläser" }] },
    { type: "divider" },
    {
      type: "entry-log",
      title: "Glas eintragen",
      submitLabel: "Eintragen",
      fields: [{ type: "number", label: "Gläser" }],
    },
  ],
});

test("the sketch follows the words someone types and never holds two games", () => {
  assert.deepEqual(sketchPlaygroundParts("", "App"), ["heading", "paragraph", "checklist"]);
  assert.deepEqual(sketchPlaygroundParts("", "Spiel"), ["heading", "quiz"]);
  assert.deepEqual(sketchPlaygroundParts("Ein Timer für Pausen", "App"), [
    "heading",
    "timer",
    "stats",
  ]);
  assert.equal(sketchPlaygroundParts("Memory mit Tieren und ein Quiz", "Spiel")[1], "memory-game");
  for (const kind of ["App", "Spiel"] as const)
    for (const idea of PLAYGROUND_IDEAS[kind]) {
      const parts = sketchPlaygroundParts(idea.goal, kind);
      assert.ok(parts.length >= 2 && parts.length <= 4, idea.label);
      assert.equal(
        parts.filter((part) => part === "quiz" || part.endsWith("-game")).length,
        kind === "Spiel" ? 1 : 0,
        idea.label,
      );
    }
});

test("every suggested idea is understood as a new app, every template builds without a provider", () => {
  for (const kind of ["App", "Spiel"] as const)
    for (const idea of PLAYGROUND_IDEAS[kind])
      assert.equal(
        classifyMarketplaceChatIntent(buildPlaygroundRequest(kind, idea.goal), false),
        "create",
        idea.label,
      );
  for (const template of PLAYGROUND_TEMPLATES) {
    const manifest = buildLocalMiraAppTemplate(template.prompt);
    assert.ok(manifest, template.id);
    assert.ok(playgroundPartsOf(manifest).includes(template.part), template.id);
  }
});

test("the finished app is described by what it really contains", () => {
  assert.deepEqual(playgroundPartsOf(tracker), ["heading", "stats", "entry-log"]);
  assert.deepEqual(playgroundHighlightsOf(tracker), ["stats", "entry-log"]);
  const suggestions = suggestPlaygroundRefinements(tracker);
  assert.ok(suggestions.includes("Ergänze eine Checkliste"));
  assert.ok(!suggestions.some((suggestion) => /wichtigsten Zahlen/.test(suggestion)));
  const quiz = buildLocalMiraAppTemplate(PLAYGROUND_TEMPLATES.at(-1)!.prompt)!;
  assert.ok(suggestPlaygroundRefinements(quiz).includes("Mach die Fragen schwerer"));
  assert.ok(!suggestPlaygroundRefinements(quiz).includes("Ergänze eine Checkliste"));
});

test("progress shows the page's three real steps and no invented percentage", () => {
  for (const [index, step] of PLAYGROUND_STEPS.entries()) {
    assert.equal(playgroundStepIndex(step.progress), index);
    assert.ok(page.includes(`setMarketplaceProgress("${step.progress}")`), step.progress);
  }
  assert.equal(playgroundStepIndex(null), -1);
  assert.match(stage, /Date\.now\(\) - startedAt/);
  assert.doesNotMatch(stage + playground, /\d+\s*%|progressbar|Math\.random/);
});

test("the playground uses Mira's own draft flow and confirms before installing", () => {
  assert.match(page, /const playgroundOpen = hash === "playground";/);
  assert.match(
    page,
    /submit\(text, messages, \{\s*includeAttachments: false,\s*preserveComposer: true,\s*marketplaceIntent,\s*\}\)/,
  );
  assert.match(page, /onConfirmInstall=\{\(\) => void confirmMarketplaceInstall\(\)\}/);
  assert.match(playground, /Persönliche Installation ausdrücklich bestätigen/);
  assert.match(playground, /describeMarketplaceAuthoredPermissions\(draft\.manifest\)/);
  assert.doesNotMatch(
    playground,
    /installMiraPersonalApp|publishMarketplaceApp|superAiChat|localStorage|fetch\(/,
  );
  // Cancelling stops the result from arriving, and says what it cannot take back.
  assert.match(page, /const cancelAppBuild = \(\) => \{[\s\S]*?generationRef\.current \+= 1;/);
  assert.match(playground, /kann beim KI-Anbieter\s+trotzdem zählen/);
});

test("movement sits behind both motion switches", () => {
  const [still, moving] = css.split("@media (prefers-reduced-motion: no-preference)");
  assert.doesNotMatch(still, /animation:|transition:/);
  assert.match(moving, /html:not\(\[data-alo-motion="reduced"\]\) \{/);
  // Endless movement only while something is really being built.
  const loops = moving.split("infinite").length - 1;
  const building = moving.slice(
    moving.indexOf('.mi-stage[data-state="building"]'),
    moving.indexOf("/* Finished:"),
  );
  assert.equal(building.split("infinite").length - 1, loops);
});
