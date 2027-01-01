export type MiraTableAlignment = "left" | "center" | "right";

export type MiraAnswerBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[]; start?: number }
  | { type: "quote"; text: string }
  | { type: "code"; language: string; text: string }
  | { type: "table"; headers: string[]; rows: string[][]; alignments?: MiraTableAlignment[] }
  | { type: "divider" };

function hasTrailingTableBoundary(line: string): boolean {
  const value = line.trim();
  if (!value.endsWith("|")) return false;
  let slashes = 0;
  for (let index = value.length - 2; index >= 0 && value[index] === "\\"; index -= 1) slashes += 1;
  return slashes % 2 === 0;
}

function hasTableBoundary(line: string): boolean {
  return line.trim().startsWith("|") || hasTrailingTableBoundary(line);
}

function tableCells(line: string): string[] {
  const value = line.trim();
  const source = value.slice(
    value.startsWith("|") ? 1 : 0,
    hasTrailingTableBoundary(value) ? -1 : undefined,
  );
  const lastTickRun = new Map<number, number>();
  for (const match of source.matchAll(/`+/g)) lastTickRun.set(match[0].length, match.index ?? -1);
  let codeTicks = 0;
  const cells: string[] = [];
  let cell = "";
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === "`") {
      let end = index + 1;
      while (source[end] === "`") end += 1;
      const length = end - index;
      if (codeTicks === length) codeTicks = 0;
      else if (!codeTicks && (lastTickRun.get(length) ?? -1) > index) codeTicks = length;
      cell += source.slice(index, end);
      index = end - 1;
    } else if (character === "\\") {
      let end = index + 1;
      while (source[end] === "\\") end += 1;
      const length = end - index;
      if (source[end] === "|" && length % 2 === 1) {
        cell += source.slice(index, end - 1) + "|";
        index = end;
      } else {
        cell += source.slice(index, end);
        index = end - 1;
      }
    } else if (character === "|" && !codeTicks) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}

function tableSeparator(line: string): string[] | null {
  const cells = tableCells(line);
  return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell)) ? cells : null;
}

function isTableStart(lines: string[], index: number): boolean {
  const line = lines[index];
  if (!line?.includes("|") || !lines[index + 1]?.includes("|")) return false;
  const separator = tableSeparator(lines[index + 1]!);
  return Boolean(separator && tableCells(line).length === separator.length);
}

function tableRowCells(line: string, width: number, boundedHeader: boolean): string[] | null {
  if (!line.trim() || !line.includes("|")) return null;
  const cells = tableCells(line);
  if (!hasTableBoundary(line)) {
    // A single unbounded pipe after a bordered table is ambiguous prose, not a row.
    if (cells.length < 2 || (boundedHeader && (cells.length <= 2 || cells.length !== width)))
      return null;
  }
  if (cells.length > width) {
    // Do not silently drop malformed extra values from an otherwise bounded row.
    return [...cells.slice(0, width - 1), cells.slice(width - 1).join(" | ")];
  }
  return Array.from({ length: width }, (_, index) => cells[index] ?? "");
}

function listItem(line: string): { ordered: boolean; text: string; number?: number } | null {
  const match = /^\s*(?:([-*+])\s+|(\d+)[.)]\s+)(.+)$/.exec(line);
  if (!match) return null;
  const number = Number(match[2]);
  return {
    ordered: Boolean(match[2]),
    text: match[3]!.trim(),
    number: Number.isSafeInteger(number) && number <= 2_147_483_647 ? number : undefined,
  };
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  return (
    /^\s{0,3}#{1,6}\s+/.test(line) ||
    /^\s*```/.test(line) ||
    /^\s*>/.test(line) ||
    Boolean(listItem(line)) ||
    /^\s*(?:\*{3,}|-{3,}|_{3,})\s*$/.test(line) ||
    isTableStart(lines, index)
  );
}

/** Parse a deliberately small, display-only Markdown subset. Raw HTML is always plain text. */
export function parseMiraAnswer(text: string): MiraAnswerBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MiraAnswerBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      // Closing heading markers require separating whitespace. C#, F# and other literal suffixes stay intact.
      blocks.push({
        type: "heading",
        level: heading[1]!.length,
        text: heading[2]!.replace(/\s+#+\s*$/, "").trim(),
      });
      index += 1;
      continue;
    }

    const fence = /^\s*```([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", language: fence[1] ?? "", text: code.join("\n") });
      continue;
    }

    if (isTableStart(lines, index)) {
      const headers = tableCells(line);
      const separator = tableSeparator(lines[index + 1]!)!;
      const boundedHeader = hasTableBoundary(line);
      const alignments: MiraTableAlignment[] = separator.map((cell) =>
        cell.endsWith(":") ? (cell.startsWith(":") ? "center" : "right") : "left",
      );
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length) {
        if (startsBlock(lines, index)) break;
        const cells = tableRowCells(lines[index] ?? "", headers.length, boundedHeader);
        if (!cells) break;
        rows.push(cells);
        index += 1;
      }
      blocks.push({
        type: "table",
        headers,
        rows,
        ...(separator.some((cell) => cell.startsWith(":") || cell.endsWith(":"))
          ? { alignments }
          : {}),
      });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index] ?? "")) {
        quote.push((lines[index] ?? "").replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", text: quote.join("\n") });
      continue;
    }

    const item = listItem(line);
    if (item) {
      const items: string[] = [];
      const ordered = item.ordered;
      while (index < lines.length) {
        const next = listItem(lines[index] ?? "");
        if (!next || next.ordered !== ordered) break;
        items.push(next.text);
        index += 1;
      }
      const start = ordered && item.number !== 1 ? item.number : undefined;
      blocks.push(
        start === undefined
          ? { type: "list", ordered, items }
          : { type: "list", ordered, items, start },
      );
      continue;
    }

    if (/^\s*(?:\*{3,}|-{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: "divider" });
      index += 1;
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && (lines[index] ?? "").trim() && !startsBlock(lines, index)) {
      paragraph.push(lines[index] ?? "");
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join("\n") });
  }

  return blocks;
}

const MIRA_CODE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  bash: "Bash",
  sh: "Shell",
  shell: "Shell",
  javascript: "JavaScript",
  js: "JavaScript",
  jsx: "JSX",
  typescript: "TypeScript",
  ts: "TypeScript",
  tsx: "TSX",
  python: "Python",
  py: "Python",
  json: "JSON",
  sql: "SQL",
  css: "CSS",
  html: "HTML",
  xml: "XML",
  yaml: "YAML",
  yml: "YAML",
  markdown: "Markdown",
  md: "Markdown",
  go: "Go",
  rust: "Rust",
  rs: "Rust",
  java: "Java",
  swift: "Swift",
  kotlin: "Kotlin",
});

export function miraCodeLanguageLabel(language: string): string | undefined {
  const key = language.trim().toLowerCase();
  return Object.hasOwn(MIRA_CODE_LABELS, key) ? MIRA_CODE_LABELS[key] : undefined;
}
