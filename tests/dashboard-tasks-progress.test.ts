import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

describe("Aufgaben-Fortschritt (Alo 1.293)", () => {
  it("rendert einen echten Progressbar mit ehrlichen aria-Werten", () => {
    assert.match(cardSource, /role="progressbar"/);
    assert.match(cardSource, /aria-valuemax=\{tasks\.length\}/);
    assert.match(cardSource, /aria-valuenow=\{done\}/);
    assert.match(cardSource, /\{done\} von \{tasks\.length\} erledigt/);
    assert.match(cardSource, /Math\.round\(\(done \/ tasks\.length\) \* 100\)/);
  });

  it("der Balken ist reine Optik — keine erfundenen Zahlen, nur echte Zählung", () => {
    // Kein hartcodierter Prozentsatz, keine Dummy-Werte im Widget.
    assert.doesNotMatch(cardSource, /width: "50%"/);
    assert.doesNotMatch(cardSource, /aria-valuenow=\{[0-9]+\}/);
  });
});
