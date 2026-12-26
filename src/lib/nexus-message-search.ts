export const NEXUS_SEARCH_LIMIT = 120;
const RESULT_LIMIT = 40;

function fold(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
}

export function searchNexusMessages<T extends { id: string; content: string }>(
  messages: readonly T[],
  query: string,
) {
  const terms = [
    ...new Set(fold(query.slice(0, NEXUS_SEARCH_LIMIT)).trim().split(/\s+/).filter(Boolean)),
  ];
  if (!terms.length) return { total: 0, hits: [] as Array<T & { excerpt: string }> };
  const matches = messages.filter((message) => {
    const content = fold(message.content);
    return terms.every((term) => content.includes(term));
  });
  return {
    total: matches.length,
    hits: matches.slice(-RESULT_LIMIT).map((message) => ({
      ...message,
      excerpt: messageExcerpt(message.content, terms),
    })),
  };
}

function messageExcerpt(content: string, terms: string[]) {
  // Map folded characters back to source offsets so accents and ß do not shift the excerpt.
  let normalized = "";
  const offsets: number[] = [];
  let sourceIndex = 0;
  for (const char of content) {
    const part = fold(char);
    normalized += part;
    for (let i = 0; i < part.length; i++) offsets.push(sourceIndex);
    sourceIndex += char.length;
  }
  const position = Math.min(...terms.map((term) => normalized.indexOf(term)));
  const matchStart = offsets[Math.max(0, position)] ?? 0;
  const start = Math.max(0, matchStart - 45);
  const end = Math.min(content.length, matchStart + 130);
  // Avoid splitting surrogate pairs.
  const safeStart = start > 0 && /[\uDC00-\uDFFF]/.test(content[start]) ? start - 1 : start;
  const safeEnd = end < content.length && /[\uDC00-\uDFFF]/.test(content[end]) ? end + 1 : end;
  return (
    (safeStart > 0 ? "…" : "") +
    content.slice(safeStart, safeEnd).trim() +
    (safeEnd < content.length ? "…" : "")
  );
}
