import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMiraRevealPlan } from "../src/lib/mira-reveal-plan";
import { MiraAnswerActions } from "../src/components/mira/MiraAnswerActions";

test("reveal never exposes a partially formed bold span, link or fenced code", () => {
  const text =
    "Ein **sehr wichtiger Text** hilft. [Mehr lesen](https://example.com/a)\n\n```ts\nconst x = 1;\nconsole.log(x);\n```\n\nDanach geht es weiter.";
  const plan = createMiraRevealPlan(text);
  for (const token of [
    "**sehr wichtiger Text**",
    "[Mehr lesen](https://example.com/a)",
    "```ts\nconst x = 1;\nconsole.log(x);\n```",
  ]) {
    const start = text.indexOf(token);
    const end = start + token.length;
    assert.ok(!plan.boundaries.some((boundary) => boundary > start && boundary < end), token);
  }
  assert.equal(plan.boundaries.at(-1), text.length);
  assert.ok(Math.abs((plan.boundaryTimesMs.at(-1) ?? 0) - plan.durationMs) < 1e-8);
  assert.ok(plan.boundaryTimesMs.every((t, i) => t > (plan.boundaryTimesMs[i - 1] ?? 0)));
});

test("reveal maintains exact long German, emoji and Markdown table text", () => {
  const source =
    "Hallo 👋🏼 — das ist Text.\n\n| Links | Rechts |\n| --- | --- |\n| A | B |\n\n1. Ein Schritt";
  const plan = createMiraRevealPlan(source);
  const tableStart = source.indexOf("| Links"),
    tableEnd = source.indexOf("\n\n1.");
  assert.ok(!plan.boundaries.some((b) => b > tableStart && b < tableEnd));
  assert.equal(plan.boundaries.at(-1), source.length);
  const long = createMiraRevealPlan("Wort ".repeat(10000));
  assert.equal(long.boundaries.at(-1), 50000);
  assert.ok(long.durationMs <= 1800);
});

test("fresh answer actions show rating buttons and collapse the rest behind a named menu", () => {
  const markup = renderToStaticMarkup(
    createElement(MiraAnswerActions, {
      speaking: false,
      onSpeak: () => {},
      onCopy: () => {},
      onBookmark: () => {},
      onRate: () => {},
      rating: "up",
      meta: { provider: "google", model: "fixture" },
    }),
  );
  assert.match(markup, /aria-label="Hilfreiche Antwort"[^>]+aria-pressed="true"/);
  assert.match(markup, /aria-label="Nicht hilfreiche Antwort"[^>]+aria-pressed="false"/);
  assert.match(markup, /aria-label="Weitere Antwortaktionen"/);
  assert.match(markup, /Bewertungen bleiben in deinem Alo-Verlauf/);
});
