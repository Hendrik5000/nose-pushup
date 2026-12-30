export type TrendSample = number | null;

/** A tiny real-data chart. Missing measurements break the line rather than becoming zero. */
export function trendSegments(samples: readonly TrendSample[]): string[] {
  const valid = samples.filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value),
  );
  if (samples.length < 2 || valid.length < 2) return [];
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const segments: string[] = [];
  let segment: string[] = [];
  const stop = () => {
    if (segment.length >= 2) segments.push(segment.join(" "));
    segment = [];
  };
  samples.forEach((value, index) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return stop();
    const x = 2 + (index * 92) / (samples.length - 1);
    const y = max === min ? 14 : 26 - ((value - min) * 24) / (max - min);
    segment.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  });
  stop();
  return segments;
}
