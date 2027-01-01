import assert from "node:assert/strict";
import test from "node:test";
import { evaluateMiraRace } from "../src/lib/mira-race-operation.ts";
import { runMiraPureOperation } from "../src/lib/mira-pure-operations.ts";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers.ts";
import { raceParts, raceSplits, raceSums, RACE_PARTS } from "../src/lib/race.ts";
import { AGENT_TOOLS } from "../src/lib/mira-agent/definitions.ts";

test("the actual RaceTool functions calculate correct sums and labels for supplied times", () => {
  const marks = [120000, 165000, 287000];
  const partial = evaluateMiraRace("home", [120, 45, 122]);
  assert.equal(partial.data.allPartsSupplied, false);
  assert.equal(partial.data.count, 3);
  assert.equal(partial.data.totalParts, RACE_PARTS);
  assert.equal(partial.data.runParts, 2);
  assert.equal(partial.data.stationParts, 1);
  assert.equal(partial.data.totalMs, marks.at(-1));
  assert.deepEqual({ run: partial.data.runMs, station: partial.data.stationMs }, raceSums(marks));
  assert.deepEqual(
    partial.data.rows.map(({ ms }) => ms),
    raceSplits(marks),
  );
  assert.deepEqual(
    partial.data.rows.map(({ label }) => label),
    raceParts("home").slice(0, 3),
  );
  assert.match(partial.output, /3 von 16 Abschnitte angegeben.*keine Hochrechnung/);
  assert.match(partial.output, /Summe der angegebenen Zeiten: 4:47./);
  assert.match(partial.output, /Laufen: 4:02. Stationen: 0:45./);
  assert.match(partial.output, /Keine Stoppuhr gestartet, nichts gespeichert, keine XP/);

  const full = evaluateMiraRace(
    "gym",
    Array.from({ length: 16 }, () => 60),
  );
  assert.equal(full.data.allPartsSupplied, true);
  assert.equal(full.data.totalMs, 960000);
  assert.equal(full.data.runMs, 480000);
  assert.equal(full.data.stationMs, 480000);
  assert.deepEqual(
    full.data.rows.map(({ label }) => label),
    raceParts("gym"),
  );
  assert.match(full.output, /Alle Zeiten angegeben; kein Trainingsnachweis/);
  assert.match(full.output, /Summe der angegebenen Zeiten: 16:00./);
});

test("explicit literal durations, hours and seconds stay local without inferred completion", () => {
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte | 2:00, 45 s, 122")!.reply,
    /4:47/,
  );
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: mit Geräten | 1:02:03")!.reply,
    /1:02:03/,
  );
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte; 2:00; 45 s, 122")!.reply,
    /4:47/,
  );
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: mit Geräten; 1:02:03")!.reply,
    /1:02:03/,
  );
  for (const invalid of [
    "ohne Geräte; | 2:00",
    "ohne Geräte | ; 2:00",
    "ohne Geräte; 2:00 | 45",
    "ohne Geräte 2:00",
    "unbekannt; 2:00",
    "ohne Geräte; 2:60",
    "ohne Geräte; 2:00,",
  ]) {
    assert.match(
      answerMiraLocalTool(`Lauf und Kraft auswerten: ${invalid}`)!.reply,
      /Bitte 1 bis 16/,
    );
  }
  assert.match(answerMiraLocalTool("Lauf und Kraft auswerten")!.reply, /Bitte 1 bis 16/);
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte | 2:60")!.reply,
    /Bitte 1 bis 16/,
  );
  assert.match(
    answerMiraLocalTool("Lauf und Kraft auswerten: ohne Geräte | 2:00,")!.reply,
    /Bitte 1 bis 16/,
  );
  assert.equal(answerMiraLocalTool("Öffne Lauf und Kraft"), null);
});

test("bounded race operation rejects bad shapes, extraneous data and out-of-range durations", () => {
  for (const params of [
    { kind: "unknown", partSeconds: [1] },
    { kind: "home", partSeconds: [] },
    { kind: "home", partSeconds: [0] },
    { kind: "home", partSeconds: [-1] },
    { kind: "home", partSeconds: [1.5] },
    { kind: "home", partSeconds: [NaN] },
    { kind: "home", partSeconds: [Infinity] },
    { kind: "home", partSeconds: ["120"] },
    { kind: "home", partSeconds: [86401] },
    { kind: "home", partSeconds: [86399, 2] },
    { kind: "home", partSeconds: Array(17).fill(1) },
    { kind: "home", partSeconds: new Array(3) },
    { kind: "home", partSeconds: [120], userId: "other" },
    { kind: "home", partSeconds: [120], save: true },
    { kind: "home", partSeconds: [120], xp: 20 },
  ])
    assert.throws(() => runMiraPureOperation("race_splits", params));
  const result = runMiraPureOperation("race_splits", { kind: "home", partSeconds: [86400] });
  assert.equal((result.data as { totalMs: number }).totalMs, 86400000);
  assert.match(result.output, /24:00:00/);
  assert.match(result.output, /Stationen: noch keine Zeit angegeben/);
});

test("race calculation is exposed by the real agent registry without account/device/provider access", () => {
  const tool = AGENT_TOOLS.find(({ function: definition }) => definition.name === "use_alo_tool");
  assert.ok(tool);
  assert.match(tool.function.description, /race_splits:/);
  const props = tool.function.parameters.properties as { operation: { enum: string[] } };
  assert.ok(props.operation.enum.includes("race_splits"));
  const names = [
    "navigator",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "window",
    "document",
    "fetch",
  ] as const;
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const name of names)
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw Error("Unexpected account/device/network access: " + name);
        },
      });
    assert.match(
      runMiraPureOperation("race_splits", { kind: "gym", partSeconds: [300, 240] }).output,
      /9:00/,
    );
    assert.match(answerMiraLocalTool("Lauf und Kraft auswerten: home | 120, 60")!.reply, /3:00/);
  } finally {
    names.forEach((name, i) => {
      if (before[i]) Object.defineProperty(globalThis, name, before[i]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});
