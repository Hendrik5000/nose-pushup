/** Shared, account-independent behavior for Alo's Zwischenablage. No clipboard access. */
export const STUDIO_TEXT_FORMATS = [
  { id: "whitespace", label: "Leerzeichen bereinigen" },
  { id: "deduplicate_lines", label: "Doppelte Zeilen entfernen" },
  { id: "uppercase", label: "Großbuchstaben" },
  { id: "lowercase", label: "Kleinbuchstaben" },
] as const;

export type StudioTextFormat = (typeof STUDIO_TEXT_FORMATS)[number]["id"];
export type StudioTextOperation = StudioTextFormat | "count";
export const MIRA_TEXT_LIMIT = 4000;
const MIRA_RESULT_LIMIT = 8000;
const MIRA_OUTPUT_LIMIT = 10000;

export function studioTextStats(text: string) {
  return {
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    characters: Array.from(text).length,
  };
}

export function formatStudioText(text: string, operation: StudioTextFormat): string {
  switch (operation) {
    case "whitespace":
      return text.trim().replace(/[ \t]+/g, " ");
    case "deduplicate_lines":
      return [...new Set(text.replace(/\r\n?/g, "\n").split("\n"))].join("\n");
    case "uppercase":
      return text.toUpperCase();
    case "lowercase":
      return text.toLowerCase();
  }
}

function hasControlCharacters(text: string): boolean {
  return Array.from(text).some((character) => {
    const code = character.charCodeAt(0);
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127;
  });
}

export function isStudioTextOperation(value: unknown): value is StudioTextOperation {
  return value === "count" || STUDIO_TEXT_FORMATS.some(({ id }) => id === value);
}

/** Only explicit text passed by the caller; never reads accounts, storage, files or clipboard. */
export function runStudioTextOperation(operation: StudioTextOperation, text: string) {
  if (
    !isStudioTextOperation(operation) ||
    !text.trim() ||
    text.length > MIRA_TEXT_LIMIT ||
    hasControlCharacters(text)
  )
    throw Error("Bitte 1 bis 4000 Zeichen Text ohne Steuerzeichen eingeben.");
  if (operation === "count") {
    const data = studioTextStats(text);
    return {
      data,
      output: `${data.words} ${data.words === 1 ? "Wort" : "Wörter"} · ${data.characters} Zeichen (Unicode-Codepunkte). Wörter nach Leerraum getrennt. Lokal gezählt.`,
    };
  }
  const transformed = formatStudioText(text, operation);
  if (transformed.length > MIRA_RESULT_LIMIT)
    throw Error("Das Ergebnis ist zu lang. Bitte einen kürzeren Text eingeben.");
  const label = STUDIO_TEXT_FORMATS.find(({ id }) => id === operation)!.label;
  // Mira's display-only Markdown parser uses triple-backtick fences. A literal closing
  // fence or CR would alter display/copy semantics. Return a JSON string instead.
  const quoted = /\r|^\s*```\s*$/m.test(transformed);
  const output =
    `${label}: lokal bearbeitet. Nichts in die Zwischenablage kopiert.\n\n` +
    (quoted
      ? "Text als JSON-Zeichenfolge (Zeilenumbrüche und Sonderzeichen bleiben erhalten):\n\n"
      : "") +
    "```text\n" +
    (quoted ? JSON.stringify(transformed) : transformed) +
    "\n```";
  if (output.length > MIRA_OUTPUT_LIMIT)
    throw Error("Das Ergebnis ist zu lang. Bitte einen kürzeren Text eingeben.");
  return { data: { text: transformed, ...studioTextStats(transformed) }, output };
}

/** Colon-delimited command from the current message only (not the clipboard). */
export function answerStudioTextCommand(input: string): string | null {
  const source = input.trimStart();
  const match =
    /^(text bereinigen|leerzeichen bereinigen|doppelte zeilen entfernen|(?:text in )?großbuchstaben|(?:text in )?grossbuchstaben|(?:text in )?kleinbuchstaben|text zählen)[ \t]*:(?:\r\n|\n|\r|[ \t])?/iu.exec(
      source,
    );
  if (!match) return null;
  const command = match[1].toLocaleLowerCase("de-DE");
  const operation =
    command === "text zählen"
      ? "count"
      : command === "doppelte zeilen entfernen"
        ? "deduplicate_lines"
        : command.endsWith("kleinbuchstaben")
          ? "lowercase"
          : /(?:groß|gross)buchstaben$/.test(command)
            ? "uppercase"
            : "whitespace";
  try {
    return runStudioTextOperation(operation, source.slice(match[0].length)).output;
  } catch (error) {
    return error instanceof Error ? error.message : "Text konnte nicht verarbeitet werden.";
  }
}
