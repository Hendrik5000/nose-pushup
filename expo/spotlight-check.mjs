import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { spotlightAnswer } from "./spotlight-answer.ts";
import { createSpotlightAccountScope } from "./spotlight-scope.ts";

const valueOf = (input) => spotlightAnswer(input)?.value;

test("Spotlight respects precedence, decimals, signs, parentheses and percent", () => {
  for (const [query, expected] of [
    ["2 + 3 × 4", 14],
    ["(2 + 3) * 4", 20],
    ["-3 + 10 ÷ 2", 2],
    ["0,5 + 1.5", 2],
    ["20% von 150", 30],
    ["50% * 8", 4],
    ["2+2=", 4],
  ])
    assert.equal(valueOf(query), expected, query);
  assert.equal(spotlightAnswer("0,1+0,2")?.text, "0,3");
  assert.equal(spotlightAnswer("123456789012344+1")?.text, "123456789012345");
  assert.equal(spotlightAnswer("1/3")?.approximate, true);
  assert.notEqual(spotlightAnswer("1/10000000000")?.text, "0");
});

test("only complete, finite, bounded mathematical expressions are evaluated", () => {
  for (const query of [
    "250",
    "1 / 0",
    "2 +",
    "1 2 + 3",
    "4..5 + 1",
    "(2 + 3",
    "2(3+4)",
    "2 ** 3",
    "1 + alert(1)",
    "3 + window.location",
    "999999999999999*9",
    "1".repeat(121) + "+2",
  ])
    assert.equal(spotlightAnswer(query), null, query);
});

test("units are converted within their dimension, with correct offsets and exact factors", () => {
  for (const [query, expected, unit] of [
    ["10 km in m", 10000, "m"],
    ["2,5 kg in g", 2500, "g"],
    ["1 lb in kg", 0.45359237, "kg"],
    ["12 in in cm", 30.48, "cm"],
    ["500 ml in l", 0.5, "l"],
    ["90 min in h", 1.5, "h"],
    ["36 km/h in m/s", 10, "m/s"],
    ["1 ha in m²", 10000, "m²"],
    ["68 °F in °C", 20, "°C"],
    ["0 °C in °F", 32, "°F"],
    ["-459,67 °F in K", 0, "K"],
  ]) {
    const answer = spotlightAnswer(query);
    assert.ok(answer, query);
    assert.equal(answer.kind, "conversion", query);
    assert.equal(answer.unit, unit);
    assert.ok(Math.abs(answer.value - expected) < 1e-10, query);
  }
  assert.equal(spotlightAnswer("90 min in h")?.text, "1,5 h");
});

test("incompatible, unsupported and impossible conversions are not invented", () => {
  for (const query of [
    "1 kg in km",
    "10 EUR in USD",
    "5 lb in l",
    "-300 °C in K",
    "-1 K in °C",
    "-0,0000000001 K in °C",
    "-273,1500000001 °C in K",
    "-459,6700000001 °F in K",
    "-500 °F in °C",
    "10 kg",
    "1 km in fake",
    "1 2 kg in g",
    "10kminm",
    "1000 kg to __proto__",
  ])
    assert.equal(spotlightAnswer(query), null, query);
});

test("native Spotlight calculates the query from the app filter", () => {
  assert.equal(spotlightAnswer("1+1=")?.text, "2");
  assert.equal(spotlightAnswer("Training"), null);
});

test("native and web Spotlight engines are byte-identical in the full repository", () => {
  const web = new URL("../src/lib/spotlight-answer.ts", import.meta.url);
  if (!existsSync(web)) return; // A standalone Expo source package already carries the synced engine.
  assert.equal(
    readFileSync(new URL("./spotlight-answer.ts", import.meta.url), "utf8"),
    readFileSync(web, "utf8"),
  );
});

test("account transition expires stale native Spotlight callbacks even after A-B-A", () => {
  const scope = createSpotlightAccountScope();
  scope.update("a");
  const original = scope.capture("a");
  assert(original.current());
  scope.update("a");
  assert(original.current(), "token refresh for the same account preserves the lease");
  scope.update("b");
  assert(!original.current());
  assert(scope.capture("b").current());
  scope.update("a");
  assert(!original.current());
  const current = scope.capture("a");
  assert(current.current());
  scope.update(null);
  assert(!current.current());
});
