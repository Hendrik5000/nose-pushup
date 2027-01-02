import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  answerNativeMiraLocal,
  NATIVE_MIRA_LOCAL_EXAMPLES,
  NATIVE_MIRA_DAILY_EXAMPLES,
  nativeMiraDailyCommand,
  nativeMiraProviderHistory,
  nativeMiraLocalMetricForPair,
  nativeMiraLocalRecipeListForPair,
  nativeMiraTurnMessages,
  runNativeMiraTurn,
} from "./mira-local-turn.ts";
import { miraBody } from "./mira-request.ts";
import { answerMiraRaceCommand, evaluateMiraRace } from "./mira-race-operation.ts";
import { answerMiraStrengthCommand } from "./mira-strength-operation.ts";
import { answerMiraRecipeCommand } from "./mira-recipe-operation.ts";
import { ingredients } from "./studio-recipe.ts";
import { oneRepMax, platesFor } from "./training-tools.ts";
import { answerMiraCalculationCommand } from "./mira-local-metric.ts";
import { validateMiraVisualAnswer } from "./mira-visual-answer.ts";

test("native Mira uses exact local calculation and text engine", () => {
  for (const [command, expected] of [
    ["Berechne 17 * 24", /408/],
    ["2,5 km in m", /2500 m/],
    ["Was ist 20% von 150?", /30/],
    ["Berechne 1/0", /gültige Rechnung/],
    ["Text zählen: A B  👍", /3 Wörter · 6 Zeichen/],
    ["Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel", /Apfel\nBirne\n/],
    ["Text in Großbuchstaben: hallo", /HALLO/],
    ["Doppelte Zeilen entfernen: ", /1 bis 4000/],
    ["Doppelte Zeilen entfernen: " + "x".repeat(4001), /1 bis 4000/],
    ["Berechne alert(1)", /gültige Rechnung/],
  ])
    assert.match(answerNativeMiraLocal(command), expected, command);
  assert.equal(answerNativeMiraLocal("Was ist Berlin?"), null);
  assert.equal(answerNativeMiraLocal("Schreibe mir ein Lied"), null);
  for (const example of NATIVE_MIRA_LOCAL_EXAMPLES)
    assert.ok(answerNativeMiraLocal(example.prompt));
});

function fixture() {
  let active = true;
  const controller = new AbortController();
  const account = { owner: "owner-a", epoch: 1, current: () => active };
  const calls = [];
  return {
    controller,
    account,
    calls,
    depart: () => {
      active = false;
    },
    run(
      content,
      history = [],
      provider = async (text, past) => {
        calls.push({ text, past });
        return "synthetic provider answer";
      },
    ) {
      return runNativeMiraTurn({
        account,
        expectedOwner: "owner-a",
        signal: controller.signal,
        content,
        history,
        provider,
      });
    },
  };
}

test("actual local turn never calls provider and only produces local-tagged messages", async () => {
  const f = fixture();
  for (const text of ["Berechne 17 * 24", "Text zählen: A B  ", "Berechne 1/0"]) {
    const result = await f.run(text);
    assert.equal(result.local, true);
    assert.equal(result.userContent, text);
    assert.equal(
      nativeMiraTurnMessages(result).every((m) => m.localTool === true),
      true,
    );
  }
  assert.equal(f.calls.length, 0);
});

test("explicit device write/read commands fail closed when no local adapter is connected", async () => {
  const f = fixture();
  for (const sample of NATIVE_MIRA_DAILY_EXAMPLES) {
    assert(nativeMiraDailyCommand(sample.prompt));
    const out = await f.run(sample.prompt);
    assert(out.local);
    assert.match(out.reply, /Keine KI-Anfrage/);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(nativeMiraDailyCommand("Wie kann ich eine Einkaufsliste hinzufügen?"), null);
  assert.equal(nativeMiraDailyCommand("Einkaufsliste hinzufügen: Milch"), "shopping-add");
  assert.equal(nativeMiraDailyCommand("Einkaufsliste hinzufügen"), "shopping-add");
});

test("account change or abort after a local daily action never exposes a stale receipt", async () => {
  let active = true;
  const controller = new AbortController();
  let release,
    called = false,
    providers = 0;
  const result = runNativeMiraTurn({
    account: { owner: "owner-a", epoch: 1, current: () => active },
    expectedOwner: "owner-a",
    signal: controller.signal,
    content: "Einkaufsliste anzeigen",
    history: [],
    provider: async () => {
      providers++;
      return "never";
    },
    localAction: async (_command, _input, current) => {
      assert(current());
      called = true;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
  });
  assert(called);
  active = false;
  controller.abort();
  release("private stale receipt");
  await assert.rejects(result, /Bitte melde dich erneut an\./);
  assert.equal(providers, 0);
});

test("later provider gets only previous ordinary pairs, never local command data", async () => {
  const f = fixture();
  const local = nativeMiraTurnMessages(await f.run("Text zählen: private local example"));
  const previous = [
    { role: "user", content: "ordinary" },
    { role: "assistant", content: "reply" },
  ];
  // Native useChats writes the whole message objects to SecureStore and
  // reopens their JSON messages unchanged. Exercise that round trip.
  const reloaded = JSON.parse(JSON.stringify({ messages: [...previous, ...local] })).messages;
  const result = await f.run("  A normal question  ", reloaded);
  assert.equal(result.local, false);
  assert.deepEqual(f.calls, [{ text: "A normal question", past: previous }]);
  assert.deepEqual(nativeMiraProviderHistory(local), []);
  assert.equal(
    nativeMiraTurnMessages(result).some((m) => m.localTool),
    false,
  );
});

test("native Mira evaluates partial and completed races exactly like Web", async () => {
  const commands = [
    "Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02",
    "Lauf und Kraft auswerten: ohne Geräte | 2:00; 45 s, 122",
    "Lauf und Kraft auswerten: gym; " + Array(16).fill(60).join(", "),
    "Lauf und Kraft auswerten: mit Geräten | 1:02:03",
    "Lauf und Kraft auswerten: home; 86400",
  ];
  const partial = answerNativeMiraLocal(commands[0]);
  assert.match(partial, /3 von 16 Abschnitte angegeben.*keine Hochrechnung/);
  assert.match(partial, /Summe der angegebenen Zeiten: 4:47/);
  assert.match(partial, /Laufen: 4:02. Stationen: 0:45/);
  assert.match(partial, /400 m Lauf/);
  assert.match(partial, /20 Burpees/);
  assert.equal(partial, answerNativeMiraLocal(commands[1]));
  const complete = answerNativeMiraLocal(commands[2]);
  assert.match(complete, /16 von 16 Abschnitte angegeben.*kein Trainingsnachweis/);
  assert.match(complete, /Summe der angegebenen Zeiten: 16:00/);
  assert.match(complete, /Laufen: 8:00. Stationen: 8:00/);
  assert.match(complete, /Wandbälle, 100 Stück/);
  assert.match(answerNativeMiraLocal(commands[3]), /1:02:03/);
  assert.match(answerNativeMiraLocal(commands[4]), /24:00:00/);
  assert.match(answerNativeMiraLocal(commands[4]), /Stationen: noch keine Zeit angegeben/);
  for (const command of commands) {
    const actual = answerNativeMiraLocal(command);
    assert.equal(actual, answerMiraRaceCommand(command));
    assert.match(actual, /Keine Stoppuhr gestartet, nichts gespeichert, keine XP/);
  }

  // Verify exact shared source bytes and independently import the corresponding
  // Web module in full-repository CI. Standalone Native packages carry the
  // synchronized source already, but may not have the Web tree.
  for (const filename of ["race.ts", "mira-race-operation.ts"]) {
    const web = new URL("../src/lib/" + filename, import.meta.url);
    if (!existsSync(web)) continue;
    assert.equal(
      readFileSync(new URL("./" + filename, import.meta.url), "utf8"),
      readFileSync(web, "utf8"),
    );
  }
  const webPath = new URL("../src/lib/mira-race-operation.ts", import.meta.url);
  if (existsSync(webPath)) {
    const web = await import(webPath.href);
    for (const command of commands)
      assert.equal(answerNativeMiraLocal(command), web.answerMiraRaceCommand(command));
    for (const [kind, times] of [
      ["home", [120, 45, 122]],
      ["gym", Array(16).fill(60)],
      ["home", [86400]],
    ])
      assert.deepEqual(evaluateMiraRace(kind, times), web.evaluateMiraRace(kind, times));
  }
});

test("race invalid, oversized and excessive times return only local input help", async () => {
  const f = fixture();
  for (const input of [
    "",
    "ohne Geräte; | 2:00",
    "ohne Geräte | ; 2:00",
    "ohne Geräte; 2:00 | 45",
    "ohne Geräte; 2:60",
    "ohne Geräte; 2:00,",
    "unbekannt; 30",
    "ohne Geräte; 0",
    "ohne Geräte; -2",
    "ohne Geräte; 1,5 s, 0",
    "ohne Geräte; 86401",
    "ohne Geräte; 86399, 2",
    "ohne Geräte; " + Array(17).fill(1).join(", "),
    "ohne Geräte; " + "1".repeat(1001),
  ]) {
    const result = await f.run("Lauf und Kraft auswerten: " + input);
    assert.equal(result.local, true);
    assert.match(result.reply, /Bitte 1 bis 16/);
    assert.doesNotMatch(result.reply, /Summe der angegebenen Zeiten/);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(answerMiraRaceCommand("Öffne Lauf und Kraft"), null);
  assert.match(answerNativeMiraLocal("Öffne Lauf und Kraft"), /^Lauf und Kraft ·/);
});

test("actual race turn never calls provider and reload keeps private race times out of later requests", async () => {
  const f = fixture();
  const command = "Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02";
  const result = await f.run(command);
  assert.equal(result.local, true);
  assert.match(result.reply, /4:47/);
  const local = nativeMiraTurnMessages(result);
  assert.ok(local.every((message) => message.localTool === true));
  assert.equal(f.calls.length, 0);
  const reloaded = JSON.parse(JSON.stringify({ messages: local })).messages;
  const ordinary = await f.run("Andere Frage", reloaded);
  assert.equal(ordinary.local, false);
  assert.deepEqual(f.calls, [{ text: "Andere Frage", past: [] }]);

  const cancelled = fixture();
  cancelled.controller.abort();
  await assert.rejects(cancelled.run(command), /erneut an/);
  assert.equal(cancelled.calls.length, 0);
  const stale = fixture();
  stale.depart();
  await assert.rejects(stale.run(command), /erneut an/);
  assert.equal(stale.calls.length, 0);
});

test("native Mira uses exact Web 1RM estimate and plate arithmetic", async () => {
  const cases = [
    ["1RM 100 kg x 5", /116,67 kg.*kein tatsächlich gemessener Bestwert/],
    ["Maximalkraft: ,5 kg mit 1", /0,5 kg.*Epley-Schätzung/],
    ["1RM 1000 kg x 12", /1\.400 kg/],
    ["Hantelscheiben: 70 kg mit 20 kg Stange", /Pro Seite: 25 kg. Gesamtgewicht: 70 kg/],
    ["Scheiben 71 kg bei 20 kg Langhantel", /Differenz: 1 kg/],
    ["Scheiben 20 kg mit 20 kg Stange", /Pro Seite: Keine. Gesamtgewicht: 20 kg/],
  ];
  for (const [command, expected] of cases) {
    const actual = answerNativeMiraLocal(command);
    assert.match(actual, expected);
    assert.equal(actual, answerMiraStrengthCommand(command).reply);
  }
  assert.equal(oneRepMax(100, 5), 100 * (1 + 5 / 30));
  assert.deepEqual(platesFor(71, 20), { side: [25], total: 70, rest: 1 });

  for (const filename of ["training-tools.ts", "mira-strength-operation.ts"]) {
    const web = new URL("../src/lib/" + filename, import.meta.url);
    if (!existsSync(web)) continue;
    assert.equal(
      readFileSync(new URL("./" + filename, import.meta.url), "utf8"),
      readFileSync(web, "utf8"),
    );
  }
  const webPath = new URL("../src/lib/mira-strength-operation.ts", import.meta.url);
  if (existsSync(webPath)) {
    const web = await import(webPath.href);
    for (const [command] of cases)
      assert.deepEqual(answerMiraStrengthCommand(command), web.answerMiraStrengthCommand(command));
  }
});

test("explicit invalid strength commands never request a provider or recommend a load", async () => {
  const f = fixture();
  for (const [prefix, args, expected] of [
    ["1RM ", "-1 kg x 5", /Bitte ein Gewicht/],
    ["1RM ", "0 kg x 5", /Bitte ein Gewicht/],
    ["1RM ", "1001 kg x 1", /Bitte ein Gewicht/],
    ["1RM ", "20 kg x 0", /1 bis 12/],
    ["1RM ", "20 kg x 13", /1 bis 12/],
    ["1RM: ", "20 kg x 1.5", /1 bis 12/],
    ["1RM: ", "1..2 kg x 5", /Bitte ein Gewicht/],
    ["1RM: ", "1".repeat(2001), /Bitte ein Gewicht/],
    ["Hantelscheiben: ", "10 kg mit 20 kg Stange", /gewicht prüfen/i],
    ["Hantelscheiben: ", "70 kg mit -20 kg Stange", /gewicht prüfen/i],
    ["Hantelscheiben: ", "1001 kg mit 20 kg Stange", /gewicht prüfen/i],
    ["Hantelscheiben: ", "70 kg mit abc", /gewicht prüfen/i],
  ]) {
    const result = await f.run(prefix + args);
    assert.equal(result.local, true);
    assert.match(result.reply, expected);
    assert.doesNotMatch(result.reply, /Geschätztes 1RM|Gesamtgewicht:/);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(answerNativeMiraLocal("Wie verbessere ich meine Maximalkraft?"), null);
});

test("real strength turns retain local privacy after transcript reload and reject stale/abort", async () => {
  const f = fixture();
  const commands = ["1RM 100 kg x 5", "Hantelscheiben: 70 kg mit 20 kg Stange"];
  const messages = [];
  for (const command of commands) {
    const result = await f.run(command);
    assert.equal(result.local, true);
    assert.ok(nativeMiraTurnMessages(result).every((message) => message.localTool === true));
    messages.push(...nativeMiraTurnMessages(result));
  }
  assert.equal(f.calls.length, 0);
  const reopened = JSON.parse(JSON.stringify({ messages })).messages;
  const ordinary = await f.run("Andere Frage", reopened);
  assert.equal(ordinary.local, false);
  assert.deepEqual(f.calls, [{ text: "Andere Frage", past: [] }]);

  const cancelled = fixture();
  cancelled.controller.abort();
  await assert.rejects(cancelled.run(commands[0]), /erneut an/);
  const stale = fixture();
  stale.depart();
  await assert.rejects(stale.run(commands[1]), /erneut an/);
  assert.equal(cancelled.calls.length + stale.calls.length, 0);
});

test("native Mira uses exact Web portion scaling and preserves non-leading amounts", async () => {
  const cases = [
    [
      "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser",
      /Für 4 Portionen:\n- 200 g Mehl\n- 400 ml Wasser/,
    ],
    [
      "Rezept von 4 auf 2 Portionen:\n1,5 EL Öl\n2.5 TL Salz\n1/2 Zitrone\nSalz nach Geschmack",
      /- 0,75 EL Öl\n- 1,25 TL Salz\n- 1\/2 Zitrone\n- Salz nach Geschmack/,
    ],
    ["Rezept von 1 auf 100 Portionen:\n1 g Mehl", /100 g Mehl/],
    ["Rezept von 100 auf 1 Portionen:\n1 g Mehl", /0,01 g Mehl/],
  ];
  for (const [command, expected] of cases) {
    const actual = answerNativeMiraLocal(command);
    assert.match(actual, expected);
    assert.equal(actual, answerMiraRecipeCommand(command).reply);
    assert.match(actual, /Nur führende Dezimalzahlen wurden umgerechnet/);
  }
  assert.deepEqual(ingredients("100 g Mehl\n200 ml Wasser", 2, 4), ["200 g Mehl", "400 ml Wasser"]);

  for (const filename of ["studio-recipe.ts", "mira-recipe-operation.ts"]) {
    const web = new URL("../src/lib/" + filename, import.meta.url);
    if (!existsSync(web)) continue;
    assert.equal(
      readFileSync(new URL("./" + filename, import.meta.url), "utf8"),
      readFileSync(web, "utf8"),
    );
  }
  const webPath = new URL("../src/lib/mira-recipe-operation.ts", import.meta.url);
  if (existsSync(webPath)) {
    const web = await import(webPath.href);
    for (const [command] of cases)
      assert.deepEqual(answerMiraRecipeCommand(command), web.answerMiraRecipeCommand(command));
  }
});

test("invalid explicit recipe inputs return bounded local help without a provider", async () => {
  const f = fixture();
  for (const [content, expected] of [
    ["Rezept von 0 auf 2 Portionen:\n100 g Mehl", /1 bis 100 Portionen/],
    ["Rezept von 1 auf 101 Portionen:\n100 g Mehl", /1 bis 100 Portionen/],
    ["Rezept von -1 auf 2 Portionen:\n100 g Mehl", /Ausgangs-/],
    ["Rezept von 1 auf 2 Portionen:", /Ausgangs-/],
    ["Rezept von 1 auf 2 Portionen:\n" + Array(21).fill("1 g Mehl").join("\n"), /1 bis 20/],
    ["Rezept von 1 auf 2 Portionen:\n" + "x".repeat(121), /120 Zeichen/],
    ["Rezept von 1 auf 2 Portionen:\n" + "x".repeat(2001), /120 Zeichen/],
    ["Rezept von 1 auf 2 Portionen:\n" + "9".repeat(117) + " g", /120 Zeichen/],
  ]) {
    const result = await f.run(content);
    assert.equal(result.local, true);
    assert.match(result.reply, expected);
    assert.doesNotMatch(result.reply, /^Für /);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(answerNativeMiraLocal("Rezept von Oma für morgen"), null);
});

test("recipe turns stay local after transcript reload and reject stale/abort", async () => {
  const f = fixture();
  const command = "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser";
  const result = await f.run(command);
  assert.equal(result.local, true);
  assert.equal(f.calls.length, 0);
  const local = nativeMiraTurnMessages(result);
  assert.ok(local.every((message) => message.localTool === true));
  const reopened = JSON.parse(JSON.stringify({ messages: local })).messages;
  const ordinary = await f.run("Andere Frage", reopened);
  assert.equal(ordinary.local, false);
  assert.deepEqual(f.calls, [{ text: "Andere Frage", past: [] }]);

  const cancelled = fixture();
  cancelled.controller.abort();
  await assert.rejects(cancelled.run(command), /erneut an/);
  const stale = fixture();
  stale.depart();
  await assert.rejects(stale.run(command), /erneut an/);
  assert.equal(cancelled.calls.length + stale.calls.length, 0);
});

test("provider context remains bounded after skipping local pairs", async () => {
  const f = fixture();
  const local = nativeMiraTurnMessages(await f.run("Text zählen: keep this local"));
  const ordinary = Array.from({ length: 10 }, (_, n) => [
    { role: "user", content: "q" + n },
    { role: "assistant", content: "a" + n },
  ]).flat();
  const mixed = ordinary.flatMap((message, n) => (n % 2 === 1 ? [message, ...local] : [message]));
  const prior = nativeMiraProviderHistory(mixed);
  assert.deepEqual(prior, ordinary.slice(-14));
  assert.deepEqual(nativeMiraProviderHistory([...ordinary, ...Array(128).fill(local).flat()]), []);
  assert.deepEqual(nativeMiraProviderHistory([...ordinary, { role: "assistant" }]), []);
  const body = miraBody("owner-a", prior, "question");
  const parsed = JSON.parse(body);
  assert.equal(parsed.messages.length, 15);
  assert.equal(body.includes("keep this local"), false);
  assert.equal(body.includes("localTool"), false);
  const unicode = "好".repeat(5800);
  assert.ok(Buffer.byteLength(miraBody("owner-a", prior, unicode)) <= 32768);
});

test("abort, stale owner or epoch reject without exposing local or provider reply", async () => {
  const f = fixture();
  f.controller.abort();
  await assert.rejects(f.run("Berechne 1+1"), /erneut an/);
  assert.equal(f.calls.length, 0);
  const stale = fixture();
  stale.depart();
  await assert.rejects(stale.run("Berechne 1+1"), /erneut an/);
  assert.equal(stale.calls.length, 0);
  const pending = fixture();
  await assert.rejects(
    pending.run("ordinary", [], async () => {
      pending.account.epoch++;
      return "stale";
    }),
    /erneut an/,
  );
});

test("standalone native text formatter stays byte-identical to Web formatter", () => {
  const web = new URL("../src/lib/studio-text.ts", import.meta.url);
  if (!existsSync(web)) return;
  assert.equal(
    readFileSync(new URL("./studio-text.ts", import.meta.url), "utf8"),
    readFileSync(web, "utf8"),
  );
});

test("real local metrics reconstruct after history reload, exactly as Web", async () => {
  const f = fixture();
  for (const command of [
    "Berechne 17 * 24",
    "Was ist 2,5 km in m?",
    "1/3",
    "1RM 100 kg x 5",
    "Scheiben 71 kg mit 20 kg Stange",
  ]) {
    const expected = answerMiraStrengthCommand(command) ?? answerMiraCalculationCommand(command);
    const messages = JSON.parse(JSON.stringify(nativeMiraTurnMessages(await f.run(command))));
    assert.deepEqual(
      nativeMiraLocalMetricForPair(messages[0], messages[1], f.account, "owner-a"),
      expected.visual,
    );
    assert.deepEqual(Object.keys(messages[1]).sort(), ["content", "localTool", "role"]);
    assert.deepEqual(nativeMiraProviderHistory(messages), []);
  }
  assert.equal(f.calls.length, 0);
  for (const name of ["mira-local-metric.ts", "mira-visual-answer.ts"]) {
    const web = new URL("../src/lib/" + name, import.meta.url);
    if (!existsSync(web)) continue;
    assert.equal(
      readFileSync(new URL("./" + name, import.meta.url), "utf8"),
      readFileSync(web, "utf8"),
    );
  }
});

test("metrics reject missing/mismatched/untagged pairs, malformed input, and stale owners", async () => {
  const f = fixture();
  const [user, answer] = nativeMiraTurnMessages(await f.run("1RM 100 kg x 5"));
  const derive = (a, b, owner = "owner-a") => nativeMiraLocalMetricForPair(a, b, f.account, owner);
  for (const [a, b] of [
    [null, answer],
    [user, null],
    [{ ...user, localTool: undefined }, answer],
    [user, { ...answer, localTool: undefined }],
    [user, { ...answer, content: "Vorherige Antwort" }],
    [answer, user],
    [{ ...user, content: "1RM 110 kg x 5" }, answer],
    [{ ...user, content: " ".repeat(2001) + user.content }, answer],
  ])
    assert.equal(derive(a, b), null);
  const spoof = { ...answer, visual: { type: "metricGrid", title: "Falsch", items: [] } };
  assert.deepEqual(derive(user, spoof), derive(user, answer));
  assert.equal(derive(user, answer, "owner-b"), null);
  for (const command of [
    "1RM 100 kg x 20",
    "Hantelscheiben: 10 kg mit 20 kg Stange",
    "Berechne 1/0",
    "Text zählen: zwei Wörter",
    "Lauf und Kraft auswerten: ohne Geräte; 2:00, 45, 122",
  ]) {
    const [a, b] = nativeMiraTurnMessages(await f.run(command));
    assert.equal(derive(a, b), null);
  }
  const moving = { owner: "owner-a", epoch: 1, current: () => true };
  let checks = 0;
  moving.current = () => {
    if (++checks === 2) moving.epoch++;
    return true;
  };
  assert.equal(nativeMiraLocalMetricForPair(user, answer, moving, "owner-a"), null);
  f.depart();
  assert.equal(derive(user, answer), null);
  assert.equal(f.calls.length, 0);
});

test("recipe cards reproduce exact validated Web list labels and order after reload", async () => {
  const f = fixture();
  const cases = [
    "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser",
    "Rezept von 4 auf 2 Portionen:\n1,5 EL Öl\n2.5 TL Salz\n1/2 Zitrone\nSalz nach Geschmack",
    "Rezept von 1 auf 2 Portionen:\n" +
      Array.from({ length: 8 }, (_, i) => "1 " + String(i) + "x".repeat(56)).join("\n"),
  ];
  const webPath = new URL("../src/lib/mira-recipe-operation.ts", import.meta.url);
  const web = existsSync(webPath) ? await import(webPath.href) : null;
  for (const command of cases) {
    const expected = answerMiraRecipeCommand(command);
    if (web) assert.deepEqual(expected, web.answerMiraRecipeCommand(command));
    const saved = JSON.parse(JSON.stringify(nativeMiraTurnMessages(await f.run(command))));
    const visual = nativeMiraLocalRecipeListForPair(saved[0], saved[1], f.account, "owner-a");
    assert.deepEqual(visual, validateMiraVisualAnswer(expected.visual));
    assert.equal(visual.type, "list");
    assert.equal(saved[1].content, expected.reply);
    assert.deepEqual(Object.keys(saved[1]).sort(), ["content", "localTool", "role"]);
    assert.deepEqual(nativeMiraProviderHistory(saved), []);
    assert.equal(nativeMiraLocalMetricForPair(saved[0], saved[1], f.account, "owner-a"), null);
  }
  assert.equal(f.calls.length, 0);
});

test("recipe card fails closed for altered, untagged, out-of-bounds and stale results", async () => {
  const f = fixture();
  const command = "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser";
  const [user, answer] = nativeMiraTurnMessages(await f.run(command));
  const derive = (a, b, owner = "owner-a") =>
    nativeMiraLocalRecipeListForPair(a, b, f.account, owner);
  for (const [a, b] of [
    [null, answer],
    [user, null],
    [{ ...user, localTool: undefined }, answer],
    [user, { ...answer, localTool: undefined }],
    [user, { ...answer, content: "Falsch" }],
    [user, { ...answer, content: "x".repeat(801) }],
    [answer, user],
    [{ ...user, content: command.replace("2 auf 4", "2 auf 3") }, answer],
    [{ ...user, content: " ".repeat(2001) + command }, answer],
  ])
    assert.equal(derive(a, b), null);
  const forged = {
    ...answer,
    visual: {
      type: "list",
      schemaVersion: 1,
      title: "Falsche Zutaten",
      items: [{ label: "Falscher Eintrag" }, { label: "Falsch" }],
    },
  };
  assert.deepEqual(derive(user, forged), derive(user, answer));
  assert.equal(derive(user, answer, "owner-b"), null);
  for (const input of [
    "Rezept von 1 auf 2 Portionen:\n1 g Mehl",
    "Rezept von 1 auf 2 Portionen:\n" + Array(9).fill("1 g Mehl").join("\n"),
    "Rezept von 1 auf 2 Portionen:\n1 g Mehl\n1 " + "x".repeat(59),
    "Rezept von 1 auf 2 Portionen:\n1 g <Mehl>\n1 g Salz",
    "Rezept von 1 auf 2 Portionen:\n1 g https://example.invalid\n1 g Salz",
    "Rezept von 0 auf 2 Portionen:\n1 g Mehl\n1 g Salz",
    "1RM 100 kg x 5",
  ]) {
    const [a, b] = nativeMiraTurnMessages(await f.run(input));
    assert.equal(derive(a, b), null, input);
  }
  const moving = { owner: "owner-a", epoch: 1, current: () => true };
  let checks = 0;
  moving.current = () => {
    if (++checks === 2) moving.epoch++;
    return true;
  };
  assert.equal(nativeMiraLocalRecipeListForPair(user, answer, moving, "owner-a"), null);
  f.depart();
  assert.equal(derive(user, answer), null);
  assert.equal(f.calls.length, 0);
});

test("Lokale Trainingsaktionen nur aus eindeutigen Aufrufen und mit verfügbarem Ziel", async () => {
  const { spotlightRouteActions } = await import("./spotlight-results.ts");
  for (const [name, id] of [
    ["Metronom", "metronome"],
    ["Glücksrad", "wheel"],
    ["Hantelscheiben", "plates"],
    ["Aufwärmen", "warmup"],
    ["Lauf und Kraft", "race"],
    ["Maximalkraft", "max"],
    ["Spielabend", "score"],
    ["Dein Charakter", "life"],
    ["Charakter", "life"],
  ]) {
    const [action] = spotlightRouteActions(name, ["Werkzeuge"]);
    assert.equal(action.tool, id);
    assert.equal(answerNativeMiraLocal("Öffne " + name), action.detail);
    assert.equal(answerNativeMiraLocal(name + " öffnen"), action.detail);
    assert.deepEqual(spotlightRouteActions(name, []), []);
  }
  assert.equal(answerNativeMiraLocal("Bitte nicht das Metronom öffnen"), null);
  assert.match(answerNativeMiraLocal("Öffne den Spielabend"), /^Spielabend ·/);
  assert.equal(answerNativeMiraLocal("Spielabend Punkte 5"), null);
  assert.deepEqual(spotlightRouteActions("Glücksrad drehen", ["Werkzeuge"]), []);
});
