type SearchableMarketplaceApp = {
  name: string;
  description: string;
  publisher: string;
};

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Search the caller's already authorized/filtered catalog only.
 * All terms must occur, even across fields. Name matches are preferred.
 * Preserve the original catalog order among equivalently ranked matches.
 */
export function searchMarketplaceApps<T extends SearchableMarketplaceApp>(
  apps: readonly T[],
  rawQuery: string,
): T[] | null {
  if (!rawQuery.trim()) return null;
  const query = normalize(rawQuery.slice(0, 160));
  if (!query) return [];
  const terms = [...new Set(query.split(" "))];
  const matches = [];
  for (const [index, app] of apps.entries()) {
    const name = normalize(app.name);
    const all = [name, normalize(app.publisher), normalize(app.description)].join(" ");
    if (!terms.every((term) => all.includes(term))) continue;
    const rank =
      name === query
        ? 0
        : name.startsWith(query)
          ? 1
          : terms.every((term) => name.includes(term))
            ? 2
            : 3;
    matches.push({ app, index, rank });
  }
  return matches.sort((a, b) => a.rank - b.rank || a.index - b.index).map(({ app }) => app);
}
