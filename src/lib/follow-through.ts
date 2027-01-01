/** A light spring: it comes after its goal, goes a little past it and settles. */
export function followThrough(
  { at, speed }: { at: number; speed: number },
  goal: number,
  seconds: number,
) {
  const next = speed + ((goal - at) * 190 - speed * 13) * seconds;
  return { at: at + next * seconds, speed: next };
}

/** A line from top to bottom that runs through `middle` and has both ends at `end`. */
export function splitLine(middle: number, end: number, height: number) {
  const [m, e] = [middle, end].map((value) => Math.round(value * 10) / 10);
  const at = (part: number) => Math.round(height * part * 10) / 10;
  return `M ${e} 0 C ${e} ${at(0.25)} ${m} ${at(0.25)} ${m} ${at(0.5)} C ${m} ${at(0.75)} ${e} ${at(0.75)} ${e} ${at(1)}`;
}
