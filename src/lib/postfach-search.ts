import { describePostfachItem, describeResolution, type PostfachItem } from "./friends/postfach";

const labels: Record<PostfachItem["kind"], string> = {
  friend_request: "Freundschaft",
  friend_accepted: "Bestätigung",
  battle_invitation: "Battle-Einladung",
  battle_accepted: "Bestätigung",
  missed_call: "Anruf",
  feature_release: "Alo-Update",
};

function normalize(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss");
}

/** Search only displayed text of already authorized and filtered items, not IDs or hidden metadata. */
export function searchPostfachItems(items: readonly PostfachItem[], query: string): PostfachItem[] {
  const words = normalize(query.slice(0, 150).trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((item) => {
    const { title, body } = describePostfachItem(item);
    const text = normalize(
      [title, body, labels[item.kind], describeResolution(item) ?? ""].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Count only further matches among already loaded, authorized items outside the current view. */
export function countOtherPostfachMatches(
  items: readonly PostfachItem[],
  visible: readonly PostfachItem[],
  query: string,
): number {
  if (!query.trim()) return 0;
  const visibleIds = new Set(visible.map((item) => item.id));
  const otherIds = new Set(
    searchPostfachItems(items, query)
      .filter((item) => !visibleIds.has(item.id))
      .map((item) => item.id),
  );
  return otherIds.size;
}
