import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  answerNativeMiraLocal,
  NATIVE_MIRA_LOCAL_EXAMPLES,
  nativeMiraProviderHistory,
  nativeMiraTurnMessages,
  runNativeMiraTurn,
} from "./mira-local-turn.ts";
import { miraBody } from "./mira-request.ts";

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
