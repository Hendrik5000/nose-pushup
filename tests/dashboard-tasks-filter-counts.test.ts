import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const cardSource = readFileSync(
  new URL("../src/components/DashboardTasksCard.tsx", import.meta.url),
  "utf8",
);

describe("Filter-Chips mit ehrlichen Zählern (Alo 1.295)", () => {
  it("jeder Filter-Chip zeigt seine echte Anzahl aus der Liste", () => {
    assert.match(
      cardSource,
      /\{option\.id === "all" \? tasks\.length : option\.id === "open" \? open : done\}/,
    );
    assert.match(cardSource, /className="tabular-nums opacity-70"/);
  });

  it("die aria-pressed-Filterlogik bleibt unverändert", () => {
    assert.match(cardSource, /aria-pressed=\{filter === option\.id\}/);
    assert.match(cardSource, /aria-label="Aufgaben-Ansicht filtern"/);
  });
});
