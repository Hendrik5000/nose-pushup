import assert from "node:assert/strict";
import test from "node:test";
import { parseNexusText, plainNexusText } from "../src/lib/nexus-text.ts";

const kinds = (text: string) => parseNexusText(text).map((part) => part.kind);
const links = (text: string) =>
  parseNexusText(text).flatMap((part) => (part.kind === "link" ? [part.href] : []));

test("links end where the sentence goes on", () => {
  assert.deepEqual(links("Schau hier: https://alo.example/a?b=1&c=2."), [
    "https://alo.example/a?b=1&c=2",
  ]);
  assert.deepEqual(links("(siehe https://alo.example/pfad)"), ["https://alo.example/pfad"]);
  assert.deepEqual(links("https://de.example/wiki/Alo_(App), dann www.alo.example!"), [
    "https://de.example/wiki/Alo_(App)",
    "https://www.alo.example/",
  ]);
  assert.deepEqual(links("https://alo.example/ein_name_mit_strichen"), [
    "https://alo.example/ein_name_mit_strichen",
  ]);
});

test("only web addresses become links", () => {
  for (const text of [
    "javascript:alert(1)",
    "data:text/html,x",
    "http://",
    "www.",
    "xhttps://a.de",
  ])
    assert.deepEqual(links(text), [], text);
});

test("marks format words and nothing else", () => {
  assert.deepEqual(kinds("**Wichtig:** Halle belegt"), ["bold", "text"]);
  assert.deepEqual(kinds("*fett* _kursiv_ ~weg~ `code`"), [
    "bold",
    "text",
    "italic",
    "text",
    "strike",
    "text",
    "code",
  ]);
  for (const text of [
    "5 * 3 * 2 = 30",
    "datei_name_neu",
    "a * b",
    "*offen",
    "**",
    "* *",
    "~",
    "3*4*5",
  ])
    assert.deepEqual(kinds(text), ["text"], text);
  assert.deepEqual(parseNexusText("*_beides_*"), [
    { kind: "bold", parts: [{ kind: "italic", parts: [{ kind: "text", text: "beides" }] }] },
  ]);
});

test("text is never lost, whatever people type", () => {
  for (const text of ["*a *b *c", "__x__", "**a*", "`*a*`", "*a\nb*", "Ende *"])
    assert.equal(
      plainNexusText(text).replace(/[*_~`\s]/g, ""),
      text.replace(/[*_~`\s]/g, ""),
      text,
    );
  const long = "*a ".repeat(1300);
  const start = performance.now();
  parseNexusText(long);
  assert.ok(performance.now() - start < 500);
});

test("lists get a bullet and the chat list a single line", () => {
  assert.equal(
    plainNexusText("**Wichtig:** Halle belegt.\n- Matten räumen\n- Schlüssel an Emre"),
    "Wichtig: Halle belegt. • Matten räumen • Schlüssel an Emre",
  );
  assert.equal(plainNexusText("-5 Grad"), "-5 Grad");
});
