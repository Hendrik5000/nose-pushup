import {
  describePostfachItem,
  describeResolution,
  isExpired,
  type PostfachItem,
} from "./friends/postfach";
import { formatPostfachWhen } from "./postfach-date";

/** Only text already rendered in the postbox, never account IDs or route metadata. */
export function formatPostfachCopy(item: PostfachItem, now = new Date()): string {
  const { title, body } = describePostfachItem(item);
  const when = formatPostfachWhen(item.createdAt, now);
  const expired =
    item.kind === "battle_invitation" && isExpired(item, now.getTime()) && !item.resolvedAt;
  const resolution = expired ? "Abgelaufen" : describeResolution(item);
  return [title, body, when?.detail ?? "Zeitpunkt unbekannt", resolution]
    .filter(Boolean)
    .join("\n");
}
