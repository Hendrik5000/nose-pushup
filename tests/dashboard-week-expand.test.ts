import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const weekCardSource = readFileSync(
  new URL("../src/components/DashboardWeekCard.tsx", import.meta.url),
  "utf8",
);

describe("Wochenblick-Aufklappen (Alo 1.294)", () => {
  it("'weitere Termine' sind jetzt ein ehrlicher Aufklapp-Button", () => {
    assert.match(weekCardSource, /const \[showAll, setShowAll\] = useState\(false\)/);
    assert.match(weekCardSource, /showAll \? scopedSlots : scopedSlots\.slice\(0, MAX_VISIBLE\)/);
    assert.match(weekCardSource, /aria-expanded=\{false\}/);
    assert.match(weekCardSource, /weitere Termine anzeigen/);
    assert.match(weekCardSource, /Weniger anzeigen/);
  });

  it("der stille Schnitt ist weg — kein '+X weitere … im Stundenplan'-Satz mehr", () => {
    assert.doesNotMatch(weekCardSource, /weiterer Termin.*im Stundenplan/);
    assert.doesNotMatch(weekCardSource, /weitere Termine.*im Stundenplan/);
  });
});
