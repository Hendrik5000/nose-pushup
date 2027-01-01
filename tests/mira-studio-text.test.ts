import assert from "node:assert/strict";
import test from "node:test";
import {
  formatStudioText,
  runStudioTextOperation,
  studioTextStats,
} from "../src/lib/studio-text.ts";
import { answerMiraLocalTool } from "../src/lib/mira-local-tool-answers.ts";
import { runMiraPureOperation } from "../src/lib/mira-pure-operations.ts";
import { parseMiraAnswer } from "../src/lib/mira-answer-markdown.ts";
import { AGENT_TOOLS } from "../src/lib/mira-agent/definitions.ts";

test("the Studio and Mira execute matching deterministic text formatting", () => {
  const cases = [
    ["whitespace", "  Hallo    Welt\t!  ", "Hallo Welt !"],
    ["deduplicate_lines", "Apfel\r\nBirne\r\nApfel\nBirne", "Apfel\nBirne"],
    ["uppercase", "Straße", "STRASSE"],
    ["lowercase", "ÄPFEL", "äpfel"],
  ] as const;
  for (const [mode, text, expected] of cases) {
    assert.equal(formatStudioText(text, mode), expected);
    assert.deepEqual(runMiraPureOperation("text_format", { mode, text }).data, {
      text: expected,
      ...studioTextStats(expected),
    });
  }
  assert.deepEqual(runStudioTextOperation("count", "A 😊\nB").data, { words: 3, characters: 5 });
});

test("explicit literal commands return copyable local text; unrelated requests remain untouched", () => {
  const reply = answerMiraLocalTool("Doppelte Zeilen entfernen:\nA\nB\nA")!;
  assert.match(reply.reply, /lokal bearbeitet/);
  assert.deepEqual(
    parseMiraAnswer(reply.reply).find(({ type }) => type === "code"),
    {
      type: "code",
      language: "text",
      text: "A\nB",
    },
  );
  const special = "\u003cscript\u003e\n```\n\u003c/script\u003e";
  const quoted = runStudioTextOperation("lowercase", special).output;
  const block = parseMiraAnswer(quoted).find(({ type }) => type === "code");
  assert.ok(block?.type === "code");
  assert.equal(JSON.parse(block.text), special);
  assert.match(answerMiraLocalTool("Text zählen: A 😊\nB")!.reply, /3 Wörter · 5 Zeichen/);
  assert.equal(answerMiraLocalTool("Lies meine Zwischenablage"), null);
  assert.equal(answerMiraLocalTool("Text bereinigen"), null);
});

test("Mira does not accept arbitrary modes, account/file fields or oversized/control text", () => {
  for (const params of [
    { mode: "read_clipboard", text: "x" },
    { mode: "uppercase", text: "x", owner: "other" },
    { mode: "uppercase", text: "x", path: "file.txt" },
    { mode: "count", text: "" },
    { mode: "count", text: "x".repeat(4001) },
    { mode: "uppercase", text: "x\u0000" },
  ])
    assert.throws(() => runMiraPureOperation("text_format", params));
  assert.match(answerMiraLocalTool("Text bereinigen: " + "x".repeat(4001))!.reply, /4000 Zeichen/);
  assert.match(answerMiraLocalTool("Text bereinigen:")!.reply, /4000 Zeichen/);
});

test("the actual agent registry exposes the local text tool without private or network access", () => {
  const definition = AGENT_TOOLS.find(({ function: tool }) => tool.name === "use_alo_tool");
  assert.ok(definition);
  assert.match(definition.function.description, /text_format:/);
  const props = definition.function.parameters.properties as { operation: { enum: string[] } };
  assert.ok(props.operation.enum.includes("text_format"));

  const names = ["navigator", "localStorage", "indexedDB", "window", "document", "fetch"] as const;
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  try {
    for (const name of names)
      Object.defineProperty(globalThis, name, {
        configurable: true,
        get() {
          throw Error("Unexpected private or network access: " + name);
        },
      });
    assert.match(
      runMiraPureOperation("text_format", { mode: "uppercase", text: "Alo" }).output,
      /ALO/,
    );
    assert.match(answerMiraLocalTool("Text in Kleinbuchstaben: ALO")!.reply, /alo/);
  } finally {
    names.forEach((name, i) => {
      if (before[i]) Object.defineProperty(globalThis, name, before[i]!);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
});
