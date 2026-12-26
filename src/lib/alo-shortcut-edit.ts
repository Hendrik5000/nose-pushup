import type { AloBody, AloRecord } from "./alo-store";

export const SHORTCUT_TARGETS = [
  "today",
  "capture",
  "search",
  "collections",
  "training",
  "mira",
] as const;

export function shortcutFormBody(
  original: AloBody | undefined,
  title: string,
  target: string,
  prompt: string,
): AloBody | null {
  const cleanTitle = title.trim();
  const cleanPrompt = prompt.trim();
  if (
    !cleanTitle ||
    cleanTitle.length > 100 ||
    !SHORTCUT_TARGETS.some((value) => value === target) ||
    (target === "mira" && (!cleanPrompt || cleanPrompt.length > 10000))
  ) {
    return null;
  }
  return {
    ...original,
    title: cleanTitle,
    target,
    prompt: target === "mira" ? cleanPrompt : "",
  };
}

export function unchangedShortcut(original: AloRecord, current?: AloRecord): boolean {
  return (
    !!current &&
    current.kind === "shortcut" &&
    current.id === original.id &&
    !original.deleted &&
    !current.deleted &&
    !original.conflict &&
    !current.conflict &&
    current.revision === original.revision &&
    current.updatedAt === original.updatedAt &&
    JSON.stringify(current.body) === JSON.stringify(original.body)
  );
}

function normalized(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .trim();
}

export function matchesShortcutTitle(title: unknown, search: string): boolean {
  const query = normalized(search);
  return (
    !query ||
    (typeof title === "string" &&
      query.split(/\s+/u).every((term) => normalized(title).includes(term)))
  );
}

export function copyShortcutDraft(original: AloRecord) {
  if (original.kind !== "shortcut" || original.deleted || original.conflict) return null;
  const body = shortcutFormBody(
    undefined,
    String(original.body.title ?? ""),
    String(original.body.target ?? ""),
    String(original.body.prompt ?? ""),
  );
  if (!body) return null;
  return {
    title: ("Kopie von " + String(body.title)).slice(0, 100),
    target: body.target,
    prompt: body.prompt,
  };
}

// Only the title and selected target are consulted; private prompt text is not searched.
export function matchesShortcutTarget(target: unknown, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "unknown") return !SHORTCUT_TARGETS.some((value) => value === target);
  return SHORTCUT_TARGETS.some((value) => value === filter) && target === filter;
}
