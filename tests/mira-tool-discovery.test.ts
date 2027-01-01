import assert from "node:assert/strict";
import { test } from "node:test";
import {
  miraLocalToolExamples,
  canPrefillMiraLocalTool,
} from "../src/lib/mira-local-tool-examples";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers";
import { ALO_TOOLS } from "../src/lib/alo-tools";
import { openMiraText } from "../src/lib/mira-start";

test("Mira discovery presents only harmless examples recognized by the exact installed local parser", () => {
  const examples = miraLocalToolExamples();
  assert.deepEqual(
    examples.map(({ id }) => id),
    ["calculate", "conversion", "max-strength", "plates", "warmup", "race", "recipe", "text"],
  );
  assert.equal(new Set(examples.map(({ id }) => id)).size, examples.length);
  for (const { prompt, label, preview } of examples) {
    assert(prompt.length > 0 && prompt.length <= 2000);
    assert(label && preview);
    const { value, caret } = openMiraText(prompt);
    assert.equal(value, prompt);
    assert.equal(caret, prompt.length);
    assert(answerMiraLocalTool(value));
    assert(!/https?:\/\/|(?:api[- ]?key|token|password)/i.test(prompt));
  }
  assert.equal(
    examples.some(({ id }) => id === "text"),
    Boolean(answerMiraLocalTool("Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel")),
  );
  const race = examples.find(({ id }) => id === "race");
  assert.ok(race);
  assert.equal(race.prompt, "Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02");
  const answer = answerMiraLocalTool(race.prompt);
  assert.match(answer!.reply, /3 von 16 Abschnitte angegeben/);
  assert.match(answer!.reply, /Summe der angegebenen Zeiten: 4:47/);
  assert.match(answer!.reply, /Keine Stoppuhr gestartet, nichts gespeichert, keine XP/);
  assert.match(ALO_TOOLS.race.hint, /Mira wertet eingegebene Zeiten aus/);
  assert.match(ALO_TOOLS.race.words, /abschnittszeiten laufzeiten auswerten/);
});

test("draft insertion fails closed across account and epoch changes, whitespace and attachments", () => {
  const valid = {
    owner: "owner",
    ownerEpoch: 1,
    currentOwner: "owner",
    currentEpoch: 1,
    draft: "",
    attachments: 0,
    busy: false,
  };
  assert(canPrefillMiraLocalTool(valid));
  for (const change of [
    { currentOwner: "other" },
    { currentEpoch: 2 },
    { currentOwner: null },
    { owner: null },
    { draft: " " },
    { draft: "existing" },
    { attachments: 1 },
    { busy: true },
  ]) {
    assert(!canPrefillMiraLocalTool({ ...valid, ...change }));
  }
});

test("example discovery does not read accounts, files, clipboard or invoke a provider", () => {
  const names = [
    "navigator",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "window",
    "document",
    "fetch",
  ] as const;
  const previous = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const name of names)
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw Error("Unexpected account/device/network access: " + name);
        },
      });
    assert.equal(miraLocalToolExamples().length, 8);
  } finally {
    names.forEach((name, i) => {
      if (previous[i]) Object.defineProperty(globalThis, name, previous[i]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});
