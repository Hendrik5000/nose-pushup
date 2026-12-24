/** Pure ranking for public catalogue and explicitly loaded account-scoped results. */
export function normalizeSearch(value: unknown) {
  return (typeof value === "string" ? value : "")
    .toLocaleLowerCase("de-DE")
    .replace(/ä|ae/g, "a")
    .replace(/ö|oe/g, "o")
    .replace(/ü|ue/g, "u")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function rankAloSearch<
  T extends { title: string; text: string; source: string; searchText?: string },
>(entries: readonly T[], search: string): T[] {
  const q = normalizeSearch(search);
  if (!q) return [];
  const tokens = q.split(" ");
  return entries
    .map((entry, order) => {
      const title = normalizeSearch(entry.title),
        text = normalizeSearch(entry.text),
        source = normalizeSearch(entry.source),
        metadata = normalizeSearch(entry.searchText);
      if (
        !tokens.every((token) =>
          [title, text, source, metadata].some((field) => field.includes(token)),
        )
      )
        return { entry, order, score: -1 };
      const base = title === q ? 1000 : title.startsWith(q) ? 800 : title.includes(q) ? 600 : 0;
      const score =
        base +
        tokens.reduce(
          (sum, token) =>
            sum +
            (title.split(" ").includes(token)
              ? 8
              : title.includes(token)
                ? 4
                : text.includes(token)
                  ? 2
                  : 1),
          0,
        ) /
          tokens.length;
      return { entry, order, score };
    })
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ entry }) => entry);
}

/** Show the matching passage, without changing the full source used by copy/share. */
export function searchExcerpt(text: string, search: string, limit = 220): string {
  const clean = text.replace(/\s+/gu, " ").trim();
  const characters = Array.from(clean);
  if (characters.length <= limit) return clean;
  const tokens = normalizeSearch(search).split(" ").filter(Boolean);
  const words = clean.matchAll(/\S+/gu);
  let offset = 0;
  for (const word of words) {
    if (tokens.some((token) => normalizeSearch(word[0]).includes(token))) {
      offset = Array.from(clean.slice(0, word.index)).length;
      break;
    }
  }
  const start = Math.max(0, Math.min(offset - Math.floor(limit / 3), characters.length - limit));
  const end = Math.min(characters.length, start + limit);
  return (
    (start ? "… " : "") +
    characters.slice(start, end).join("").trim() +
    (end < characters.length ? " …" : "")
  );
}

/** Match entire visible words with the same German normalization used for ranking. */
export function searchExcerptParts(text: string, search: string) {
  const tokens = normalizeSearch(search).split(" ").filter(Boolean);
  return searchExcerpt(text, search)
    .split(/(\s+)/u)
    .map((part) => ({
      text: part,
      match: tokens.some((token) => normalizeSearch(part).includes(token)),
    }));
}
