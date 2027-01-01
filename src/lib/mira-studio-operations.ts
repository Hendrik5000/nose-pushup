import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { entries, ingredients, newItem, scoreboard, type Entry, type Scope } from "./studio";

/** Only text/structured entries with an existing user-facing studio renderer. No files are read. */
export const MIRA_STUDIO_TEXT_TOOLS = ["prompts", "inbox", "travel", "recipes", "score"] as const;
export type MiraStudioTextTool = (typeof MIRA_STUDIO_TEXT_TOOLS)[number];
export type MiraStudioPermission = { read: boolean; write: boolean };
type Store = (scope: Scope, tool: MiraStudioTextTool, entry?: Entry) => Promise<Entry[]>;

export type MiraStudioOperation =
  | { kind: "list"; tool: MiraStudioTextTool }
  | { kind: "read"; tool: MiraStudioTextTool; id: string }
  | { kind: "create"; tool: MiraStudioTextTool; title: string; content: string }
  | { kind: "replace"; tool: MiraStudioTextTool; id: string; version: string; content: string };
export type MiraStudioResult =
  | { kind: "list"; rows: Array<{ id: string; title: string; version: string }> }
  | {
      kind: "read";
      id: string;
      title: string;
      version: string;
      content: string;
      truncated: boolean;
    }
  | { kind: "created" | "updated"; id: string; title: string; version: string };

const isTool = (value: unknown): value is MiraStudioTextTool =>
  typeof value === "string" && (MIRA_STUDIO_TEXT_TOOLS as readonly string[]).includes(value);
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
const hasControlCharacters = (value: string) =>
  Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127;
  });
const text = (value: unknown, limit: number) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.length <= limit &&
  !hasControlCharacters(value)
    ? value
    : null;
const safeId = (value: unknown) =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? value : null;

function scopeNow(scope: Scope) {
  if (!scope.owner || getAloOwner() !== scope.owner || getAloOwnerEpoch() !== scope.epoch)
    throw Error("Konto gewechselt.");
}

/** Use the exact same content rules/shape as the existing recipes and scoreboard panels. */
function normalizedContent(tool: MiraStudioTextTool, value: unknown): string | null {
  const raw = text(value, 12000);
  if (!raw) return null;
  if (tool !== "recipes" && tool !== "score") return raw;
  try {
    const data: unknown = JSON.parse(raw);
    if (!record(data)) return null;
    if (tool === "recipes") {
      if (!exact(data, ["raw", "base", "method"])) return null;
      const lines = text(data.raw, 4000),
        method = typeof data.method === "string" ? data.method : null;
      if (
        !lines ||
        method === null ||
        method.length > 6000 ||
        hasControlCharacters(method) ||
        typeof data.base !== "number"
      )
        return null;
      ingredients(lines, data.base, data.base);
      return JSON.stringify({ raw: lines, base: data.base, method });
    }
    if (
      !exact(data, ["names", "rounds"]) ||
      !Array.isArray(data.names) ||
      !Array.isArray(data.rounds)
    )
      return null;
    if (data.rounds.length > 100 || !data.names.every((name) => typeof name === "string"))
      return null;
    if (
      !data.rounds.every(
        (round) => Array.isArray(round) && round.every((n) => typeof n === "number"),
      )
    )
      return null;
    scoreboard(data.names, data.rounds);
    return JSON.stringify({ names: data.names, rounds: data.rounds });
  } catch {
    return null;
  }
}

/** No arbitrary IDs, fields, URL navigation or filesystem access. */
export function parseMiraStudioOperation(value: unknown): MiraStudioOperation | null {
  if (!record(value) || !isTool(value.tool)) return null;
  const tool = value.tool;
  if (value.kind === "list" && exact(value, ["kind", "tool"])) return { kind: "list", tool };
  const id = safeId(value.id);
  if (value.kind === "read" && id && exact(value, ["kind", "tool", "id"]))
    return { kind: "read", tool, id };
  const content = normalizedContent(tool, value.content);
  if (!content) return null;
  if (value.kind === "create" && exact(value, ["kind", "tool", "title", "content"])) {
    const title = text(value.title, 160)?.trim();
    return title ? { kind: "create", tool, title, content } : null;
  }
  const version = safeId(value.version);
  if (
    value.kind === "replace" &&
    id &&
    version &&
    exact(value, ["kind", "tool", "id", "version", "content"])
  )
    return { kind: "replace", tool, id, version, content };
  return null;
}

/** Read or mutate one allowed private Studio entry with explicit scoped authority. */
export async function executeMiraStudioOperation(
  raw: unknown,
  scope: Scope,
  permission: MiraStudioPermission,
  store: Store = entries,
): Promise<MiraStudioResult> {
  const operation = parseMiraStudioOperation(raw);
  if (!operation) throw Error("Ungültige Werkzeugaktion.");
  scopeNow(scope);
  if (operation.kind === "list" || operation.kind === "read") {
    if (permission.read !== true)
      throw Error("Private Werkzeuge sind für diesen Auftrag nicht freigegeben.");
    const rows = await store(scope, operation.tool);
    scopeNow(scope);
    if (operation.kind === "list")
      return {
        kind: "list",
        rows: rows.slice(0, 40).map(({ id, title, version }) => ({ id, title, version })),
      };
    const row = rows.find((one) => one.id === operation.id);
    if (!row) throw Error("Eintrag nicht gefunden.");
    return {
      kind: "read",
      id: row.id,
      title: row.title,
      version: row.version,
      content: row.text.slice(0, 12000),
      truncated: row.text.length > 12000,
    };
  }
  if (permission.write !== true) throw Error("Änderung für diesen Auftrag nicht freigegeben.");
  let draft: Entry;
  if (operation.kind === "create") draft = newItem(operation.title, operation.content);
  else {
    if (permission.read !== true) throw Error("Bearbeitung erfordert den freigegebenen Eintrag.");
    const rows = await store(scope, operation.tool);
    scopeNow(scope);
    const previous = rows.find((one) => one.id === operation.id);
    if (!previous || previous.version !== operation.version)
      throw Error("Eintrag wurde geändert. Bitte neu lesen.");
    // Keep an existing attachment and category unchanged. The bytes are never sent to Mira.
    draft = { ...previous, text: operation.content };
  }
  scopeNow(scope);
  const rows = await store(scope, operation.tool, draft);
  scopeNow(scope);
  const saved = rows.find((one) => one.id === draft.id);
  if (
    !saved ||
    saved.text !== draft.text ||
    saved.title !== draft.title ||
    saved.version === draft.version
  )
    throw Error("Speicherung nicht bestätigt.");
  return {
    kind: operation.kind === "create" ? "created" : "updated",
    id: saved.id,
    title: saved.title,
    version: saved.version,
  };
}

type TextCommand = {
  tool: MiraStudioTextTool;
  operation: "create" | "replace";
  title: string;
  content: string;
};
/** Narrow literal commands: title and the new text must both come from the person. */
export function looksLikeMiraStudioTextCommand(input: string): boolean {
  return /^(?:speichere(?: eine?)?|erstelle(?: eine?)?|bearbeite(?: die)?|ändere(?: die)?)\s+(?:vorlage|reise|rezept|spielabend|sharebox(?:-eintrag)?)(?::|\s+namens\s+)/iu.test(
    input.trim(),
  );
}

export function parseMiraStudioTextCommand(input: string): TextCommand | null {
  if (input.length > 12000) return null;
  const match =
    /^(speichere(?: eine?)?|erstelle(?: eine?)?|bearbeite(?: die)?|ändere(?: die)?)\s+(vorlage|reise|rezept|spielabend|sharebox(?:-eintrag)?):\s*([^|\r\n]{1,160})\s*\|\s*([\s\S]+)$/iu.exec(
      input.trim(),
    ) ??
    /^(speichere(?: eine?)?|erstelle(?: eine?)?|bearbeite(?: die)?|ändere(?: die)?)\s+(vorlage|reise|rezept|spielabend|sharebox(?:-eintrag)?)\s+namens\s+([^|\r\n]{1,160}?)\s+mit dem Text\s+([\s\S]+)$/iu.exec(
      input.trim(),
    );
  if (!match) return null;
  const label = match[2].toLocaleLowerCase("de-DE");
  const tool: MiraStudioTextTool = label.startsWith("sharebox")
    ? "inbox"
    : label === "reise"
      ? "travel"
      : label === "rezept"
        ? "recipes"
        : label === "spielabend"
          ? "score"
          : "prompts";
  const title = text(match[3], 160)?.trim();
  let payload = match[4];
  if (tool === "recipes" && !payload.trimStart().startsWith("{")) {
    const pieces = payload.split("|");
    if (pieces.length !== 3 || !/^\d{1,3}$/.test(pieces[0].trim())) return null;
    payload = JSON.stringify({
      base: Number(pieces[0].trim()),
      raw: pieces[1].trim(),
      method: pieces[2].trim(),
    });
  }
  if (tool === "score" && !payload.trimStart().startsWith("{")) {
    // A named new game may be created empty; never invent or overwrite existing scores.
    if (/^(?:bearbeite|ändere)/i.test(match[1])) return null;
    payload = JSON.stringify({
      names: payload
        .split(/[,\n]+/)
        .map((name) => name.trim())
        .filter(Boolean),
      rounds: [],
    });
  }
  const content = normalizedContent(tool, payload);
  if (!title || !content) return null;
  return {
    tool,
    operation: /^(?:bearbeite|ändere)/i.test(match[1]) ? "replace" : "create",
    title,
    content,
  };
}

/** A fresh explicit chat request authorizes only this matching entry, never a destructive action. */
export async function executeMiraStudioTextCommand(
  command: TextCommand,
  scope: Scope,
  store: Store = entries,
): Promise<MiraStudioResult> {
  scopeNow(scope);
  if (command.operation === "create")
    return executeMiraStudioOperation(
      { kind: "create", tool: command.tool, title: command.title, content: command.content },
      scope,
      { read: false, write: true },
      store,
    );
  const rows = await store(scope, command.tool);
  scopeNow(scope);
  const title = command.title.toLocaleLowerCase("de-DE").trim();
  const matches = rows.filter((one) => one.title.toLocaleLowerCase("de-DE").trim() === title);
  if (matches.length !== 1)
    throw Error(matches.length ? "Titel ist mehrdeutig." : "Eintrag nicht gefunden.");
  const row = matches[0];
  return executeMiraStudioOperation(
    {
      kind: "replace",
      tool: command.tool,
      id: row.id,
      version: row.version,
      content: command.content,
    },
    scope,
    { read: true, write: true },
    store,
  );
}
