/**
 * Alo 1.236: Atmungs-Coach - Phasen-Abfolge, Rundung und Fallbacks.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BREATHING_PATTERNS,
  breathingPatternTotalSeconds,
  getBreathingPattern,
  phaseAt,
} from "../src/lib/breathing-coach";

describe("breathing-coach", () => {
  const box = getBreathingPattern("box");
  const entspannung = getBreathingPattern("entspannung");

  it("kennt genau die zwei Muster mit korrekten Gesamtdauern", () => {
    assert.equal(BREATHING_PATTERNS.length, 2);
    assert.equal(breathingPatternTotalSeconds(box), 16);
    assert.equal(breathingPatternTotalSeconds(entspannung), 19);
  });

  it("box: startet mit ein/4s und wechselt in der 4-4-4-4-Abfolge", () => {
    assert.deepEqual(phaseAt(box, 0), { kind: "ein", secondsLeft: 4, cycle: 0 });
    assert.deepEqual(phaseAt(box, 4000), { kind: "halten", secondsLeft: 4, cycle: 0 });
    assert.deepEqual(phaseAt(box, 8000), { kind: "aus", secondsLeft: 4, cycle: 0 });
    assert.deepEqual(phaseAt(box, 12000), { kind: "pause", secondsLeft: 4, cycle: 0 });
  });

  it("box: Sekunden laufen herunter und der Zyklus wickelt korrekt um", () => {
    assert.deepEqual(phaseAt(box, 1000), { kind: "ein", secondsLeft: 3, cycle: 0 });
    assert.deepEqual(phaseAt(box, 13000), { kind: "pause", secondsLeft: 3, cycle: 0 });
    assert.deepEqual(phaseAt(box, 16000), { kind: "ein", secondsLeft: 4, cycle: 1 });
  });

  it("entspannung: 4-7-8-Abfolge mit ablaufenden Sekunden", () => {
    assert.deepEqual(phaseAt(entspannung, 0), { kind: "ein", secondsLeft: 4, cycle: 0 });
    assert.deepEqual(phaseAt(entspannung, 4000), { kind: "halten", secondsLeft: 7, cycle: 0 });
    assert.deepEqual(phaseAt(entspannung, 11000), { kind: "aus", secondsLeft: 8, cycle: 0 });
    assert.deepEqual(phaseAt(entspannung, 18500), { kind: "aus", secondsLeft: 1, cycle: 0 });
  });

  it("behandelt elapsedMs <= 0 und NaN ehrlich wie 'gerade gestartet'", () => {
    const start = { kind: "ein", secondsLeft: 4, cycle: 0 };
    assert.deepEqual(phaseAt(box, -5), start);
    assert.deepEqual(phaseAt(box, Number.NaN), start);
    assert.deepEqual(phaseAt(box, Number.POSITIVE_INFINITY), start);
  });

  it("getBreathingPattern fällt bei unbekannten IDs ehrlich auf Box zurück", () => {
    assert.equal(getBreathingPattern("entspannung").id, "entspannung");
    assert.equal(getBreathingPattern("unbekannt").id, "box");
    assert.equal(getBreathingPattern(null).id, "box");
  });
});
