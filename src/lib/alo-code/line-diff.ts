export type DiffLine = { kind: "same" | "add" | "remove"; text: string };
export type DiffHunk = { oldStart: number; newStart: number; lines: DiffLine[] };

const MAX_CELLS = 4_000_000;
const splitLines = (text: string | null) => (text ? text.replace(/\n$/, "").split("\n") : []);

function middle(before: string[], after: string[]): DiffLine[] {
  const all = (): DiffLine[] => [
    ...before.map((text): DiffLine => ({ kind: "remove", text })),
    ...after.map((text): DiffLine => ({ kind: "add", text })),
  ];
  // Beyond this size the exact comparison would freeze the page.
  if (!before.length || !after.length || before.length * after.length > MAX_CELLS) return all();
  const width = after.length + 1;
  const table = new Uint32Array((before.length + 1) * width);
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = after.length - 1; j >= 0; j--)
      table[i * width + j] =
        before[i] === after[j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      lines.push({ kind: "same", text: before[i] });
      i++;
      j++;
    } else if (
      i < before.length &&
      (j >= after.length || table[(i + 1) * width + j] >= table[i * width + j + 1])
    )
      lines.push({ kind: "remove", text: before[i++] });
    else lines.push({ kind: "add", text: after[j++] });
  }
  return lines;
}

/** Changed places with a few unchanged lines around them. */
export function diffHunks(before: string | null, after: string | null, context = 3): DiffHunk[] {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  )
    end++;
  const same = (text: string): DiffLine => ({ kind: "same", text });
  const lines = [
    ...a.slice(0, start).map(same),
    ...middle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(same),
  ];
  const keep = new Set<number>();
  lines.forEach((line, index) => {
    if (line.kind !== "same")
      for (let near = index - context; near <= index + context; near++) keep.add(near);
  });
  const hunks: DiffHunk[] = [];
  let oldLine = 1;
  let newLine = 1;
  lines.forEach((line, index) => {
    if (keep.has(index)) {
      if (!keep.has(index - 1) || !hunks.length)
        hunks.push({ oldStart: oldLine, newStart: newLine, lines: [] });
      hunks[hunks.length - 1].lines.push(line);
    }
    if (line.kind !== "add") oldLine++;
    if (line.kind !== "remove") newLine++;
  });
  return hunks;
}

export function countChanges(hunks: DiffHunk[]): { added: number; removed: number } {
  const lines = hunks.flatMap((hunk) => hunk.lines);
  return {
    added: lines.filter((line) => line.kind === "add").length,
    removed: lines.filter((line) => line.kind === "remove").length,
  };
}
