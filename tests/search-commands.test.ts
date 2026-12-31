import assert from "node:assert/strict";
import test from "node:test";
import { searchCommands } from "../src/lib/search-commands.ts";

const labels = (query: string) => searchCommands(query).map(({ label }) => label);
const card = (query: string) => {
  const first = searchCommands(query)[0];
  return first.kind === "save" ? first.card : null;
};

test("a short order with a value is shown in full and can be done at once", () => {
  assert.equal(labels("Aufgabe Müll rausbringen")[0], "Aufgabe „Müll rausbringen“ anlegen");
  assert.equal(labels("wasser 250")[0], "250 ml Wasser eintragen");
  assert.equal(labels("0,5 l Wasser")[0], "500 ml Wasser eintragen");
  assert.equal(labels("Wecker 6:30")[0], "Wecker auf 06:30 Uhr stellen");
  assert.deepEqual(card("kaufe Milch, Brot und Eier"), {
    type: "addShopping",
    schemaVersion: 1,
    items: ["Milch", "Brot", "Eier"],
  });
});

test("what Alo would not accept is never offered", () => {
  for (const query of ["wasser 90000", "wecker 27:00", "aufgabe", "wasser 0"])
    assert.ok(
      searchCommands(query).every(({ kind }) => kind !== "save"),
      query,
    );
});

test("tools, design and places are found by everyday words, Mira comes last", () => {
  assert.equal(labels("dunkel")[0], "Dunkel stellen");
  assert.ok(labels("zeugnis").includes("Noten öffnen"));
  assert.ok(labels("bpm").includes("Metronom öffnen"));
  assert.equal(labels("Warum ist der Himmel blau?").length, 1);
  for (const query of ["dunkel", "wasser 250", "xyz"])
    assert.equal(searchCommands(query).at(-1)!.kind, "mira");
  assert.deepEqual(searchCommands(" a "), []);
  assert.ok(searchCommands("e e").length <= 5);
});

test("metronome shortcuts only promise valid tempos", () => {
  assert.equal(searchCommands("metronom 112")[0].id, "say-metronome");
  for (const query of ["metronom 29", "metronom 241", "metronom 999"])
    assert.ok(
      searchCommands(query).every(({ id }) => id !== "say-metronome"),
      query,
    );
});
