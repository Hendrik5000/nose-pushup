type SearchableMessage = { id: number; sender: string; text: string };

export function findLeitstelleMessages(
  messages: readonly SearchableMessage[],
  query: string,
): number[] {
  const cleaned = query.trim().slice(0, 120);
  if (!cleaned) return [];
  if (/^#[0-9]+$/.test(cleaned)) {
    const id = Number(cleaned.slice(1));
    return Number.isSafeInteger(id) && id > 0
      ? messages.filter((message) => message.id === id).map((message) => message.id)
      : [];
  }
  const normalize = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("de-DE");
  const needle = normalize(cleaned);
  return messages
    .filter(
      (message) =>
        normalize(message.sender).includes(needle) || normalize(message.text).includes(needle),
    )
    .map((message) => message.id)
    .reverse();
}

export function nextLeitstelleMatch(
  matches: readonly number[],
  current: number | null,
  direction: 1 | -1,
) {
  if (!matches.length) return null;
  const index = current === null ? -1 : matches.indexOf(current);
  if (index < 0) return matches[0];
  return matches[(index + direction + matches.length) % matches.length];
}
