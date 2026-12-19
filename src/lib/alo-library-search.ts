export const ALO_LIBRARY_QUERY_LIMIT = 100;
type QueryStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function queryKey(userId: string): string | null {
  return userId ? `alo-library-query-v1:${encodeURIComponent(userId)}` : null;
}

export function libraryQueryStorage(): QueryStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readLibraryQuery(storage: QueryStorage | null, userId: string): string {
  const key = queryKey(userId);
  if (!key || !storage) return "";
  try {
    return (storage.getItem(key) ?? "").slice(0, ALO_LIBRARY_QUERY_LIMIT);
  } catch {
    return "";
  }
}

export function saveLibraryQuery(storage: QueryStorage | null, userId: string, value: string) {
  const key = queryKey(userId);
  if (!key || !storage) return;
  try {
    if (value.trim()) storage.setItem(key, value.slice(0, ALO_LIBRARY_QUERY_LIMIT));
    else storage.removeItem(key);
  } catch {
    // The search continues in component state when browser storage is disabled.
  }
}

function normalizeWords(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/ß/g, "ss")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function germanSpellings(text: string): string[] {
  return [...new Set([text, text.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u")])];
}

function withinOneEdit(word: string, candidate: string): boolean {
  if (word.length < 4 || candidate.length < 4 || Math.abs(word.length - candidate.length) > 1)
    return false;
  const [short, long] = word.length <= candidate.length ? [word, candidate] : [candidate, word];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (short.length !== long.length) return short.slice(i) === long.slice(i + 1);
  if (i === short.length || short.slice(i + 1) === long.slice(i + 1)) return true;
  return (
    i + 1 < short.length &&
    short[i] === long[i + 1] &&
    short[i + 1] === long[i] &&
    short.slice(i + 2) === long.slice(i + 2)
  );
}

/** Match labels and descriptive words without sending searches outside the app. */
export function matchesLibraryQuery(rawQuery: string, label: string, description = ""): boolean {
  const query = normalizeWords(rawQuery.slice(0, ALO_LIBRARY_QUERY_LIMIT));
  if (!query) return true;
  const values = germanSpellings(normalizeWords(label + " " + description));
  return germanSpellings(query).some((spelling) =>
    values.some((text) => {
      if (text.includes(spelling)) return true;
      const candidates = text.split(" ");
      return spelling
        .split(" ")
        .every((word) =>
          candidates.some(
            (candidate) => candidate.startsWith(word) || withinOneEdit(word, candidate),
          ),
        );
    }),
  );
}
