const SENTENCE_END = /[.!?…]+["'“”’)}\]]*$/u;
const MAX_SENTENCE_PAUSE_MS = 90;
type Range = { start: number; end: number };

/** A buffered reveal must not temporarily display half of a Markdown construct. */
function protectedMarkdownRanges(text: string): Range[] {
  const ranges: Range[] = [];
  const lines = [...text.matchAll(/[^\r\n]*(?:\r?\n|\r|$)/g)].filter((match) => match[0].length);
  let fenceStart: number | null = null;
  let tableStart = -1;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index][0];
    const start = lines[index].index ?? 0;
    const end = start + line.length;
    const trimmed = line.trim();
    if (/^\x60{3}/.test(trimmed)) {
      if (fenceStart === null) fenceStart = start;
      else {
        ranges.push({ start: fenceStart, end });
        fenceStart = null;
      }
      continue;
    }
    if (fenceStart !== null) continue;
    if (tableStart >= 0) {
      if (line.includes("|")) ranges.push({ start, end });
      else tableStart = -1;
    } else if (line.includes("|") && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1]?.[0] ?? "")) {
      tableStart = index;
      ranges.push({ start, end: end + lines[index + 1][0].length });
    }
    if (/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s*|(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(trimmed)) {
      ranges.push({ start, end });
    }
  }
  if (fenceStart !== null) ranges.push({ start: fenceStart, end: text.length });
  // Same bounded inline shapes the display-only Markdown renderer understands.
  const inline =
    /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\x60([^\x60]+)\x60|\*([^*\n]+)\*/g;
  for (const match of text.matchAll(inline)) {
    const start = match.index ?? 0;
    ranges.push({ start, end: start + match[0].length });
  }
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Range[] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

export function createMiraRevealPlan(text: string) {
  const boundaries: number[] = [];
  const sentenceEndBoundaries: number[] = [];
  const ranges = protectedMarkdownRanges(text);
  let rangeIndex = 0;
  for (const match of text.matchAll(/\S+\s*/gu)) {
    const boundary = (match.index ?? 0) + match[0].length;
    while (rangeIndex < ranges.length && ranges[rangeIndex].end <= boundary) rangeIndex++;
    const activeRange = ranges[rangeIndex];
    if (activeRange && activeRange.start < boundary && boundary < activeRange.end) continue;
    boundaries.push(boundary);
    const word = match[0].trimEnd();
    if (SENTENCE_END.test(word) && !/^\d+[.)]$/.test(word)) sentenceEndBoundaries.push(boundary);
  }
  // Protected blocks may end at whitespace rather than a word; always reach the exact source length.
  if (text.length && boundaries.at(-1) !== text.length) boundaries.push(text.length);
  const pauses = new Set(sentenceEndBoundaries);
  const nominal: number[] = [];
  let elapsed = 0;
  for (let index = 0; index < boundaries.length; index++) {
    elapsed +=
      index === 0 ? 55 : 38 + (pauses.has(boundaries[index - 1]) ? MAX_SENTENCE_PAUSE_MS : 0);
    nominal.push(elapsed);
  }
  const durationMs = Math.min(1800, Math.max(420, elapsed));
  const scale = elapsed > 0 ? durationMs / elapsed : 1;
  return {
    boundaries,
    sentenceEndBoundaries,
    boundaryTimesMs: nominal.map((time) => time * scale),
    durationMs,
  };
}
