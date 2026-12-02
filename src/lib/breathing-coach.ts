/**
 * Alo 1.236: Atmungs-Coach (gerätelokal, ohne Datenhaltung).
 * Zwei bewährte, ehrlich beschriebene Muster — rein rechnerisch, keine
 * Gesundheitsversprechen. Die Phase wird aus der verstrichenen Zeit
 * berechnet (pure Funktion), damit die UI nur eine Uhr braucht.
 */

export type BreathingPhaseKind = "ein" | "halten" | "aus" | "pause";

export type BreathingPhase = {
  kind: BreathingPhaseKind;
  /** Verbleibende Sekunden in dieser Phase (aufgerundet, min. 1). */
  secondsLeft: number;
  /** Abgeschlossene Atemzyklen seit Start. */
  cycle: number;
};

export type BreathingPatternId = "box" | "entspannung";

export type BreathingPattern = {
  id: BreathingPatternId;
  label: string;
  description: string;
  /** Sekunden je Phase, in dieser Reihenfolge. */
  seconds: readonly number[];
  kinds: readonly BreathingPhaseKind[];
};

export const BREATHING_PATTERNS: readonly BreathingPattern[] = [
  {
    id: "box",
    label: "Box Breathing",
    description: "4 Sekunden ein · halten · aus · halten. Für Ruhe vor konzentrierter Arbeit.",
    seconds: [4, 4, 4, 4],
    kinds: ["ein", "halten", "aus", "pause"],
  },
  {
    id: "entspannung",
    label: "4-7-8-Entspannung",
    description: "4 Sekunden ein, 7 halten, 8 aus. Bewährt zur Entspannung am Abend.",
    seconds: [4, 7, 8],
    kinds: ["ein", "halten", "aus"],
  },
] as const;

export function getBreathingPattern(id: unknown): BreathingPattern {
  return BREATHING_PATTERNS.find((p) => p.id === id) ?? BREATHING_PATTERNS[0];
}

function patternDuration(pattern: BreathingPattern): number {
  return pattern.seconds.reduce((sum, s) => sum + s, 0);
}

/**
 * Phase zum Zeitpunkt elapsedMs (ms seit Start). elapsedMs < 0 oder
 * nicht-endlich wird ehrlich wie "gerade gestartet" behandelt.
 */
export function phaseAt(pattern: BreathingPattern, elapsedMs: number): BreathingPhase {
  const total = patternDuration(pattern) * 1000;
  const safe = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const cycle = Math.floor(safe / total);
  let within = safe - cycle * total;
  for (let i = 0; i < pattern.seconds.length; i++) {
    const duration = pattern.seconds[i] * 1000;
    if (within < duration) {
      const secondsLeft = Math.max(1, Math.ceil((duration - within) / 1000));
      return { kind: pattern.kinds[i], secondsLeft, cycle };
    }
    within -= duration;
  }
  // Erreichbar nur durch Rundungsfehler — ehrlich auf den Zyklusstart zurück.
  return { kind: pattern.kinds[0], secondsLeft: pattern.seconds[0], cycle };
}

export function breathingPatternTotalSeconds(pattern: BreathingPattern): number {
  return patternDuration(pattern);
}
