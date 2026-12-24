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
  return text.normalize("NFKC").toLocaleLowerCase("de-DE");
}

/** Search only displayed text of already authorized and filtered items, not IDs or hidden metadata. */
export function searchPostfachItems(items: readonly PostfachItem[], query: string): PostfachItem[] {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((item) => {
    const { title, body } = describePostfachItem(item);
    const text = normalize(
      [title, body, labels[item.kind], describeResolution(item) ?? ""].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}
