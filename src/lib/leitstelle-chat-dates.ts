type DatedMessage = { id: number; created: number };

/** Date separators follow the displayed message order, never rearrange it.
 * A local civil day is intentional: it agrees with the visible message times.
 */
export function leitstelleChatDayLabels(
  messages: readonly DatedMessage[],
  timeZone?: string,
): Map<number, string> {
  const format = new Intl.DateTimeFormat("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  });
  const labels = new Map<number, string>();
  let previous: string | null = null;
  for (const message of messages) {
    const date = new Date(message.created);
    if (!Number.isFinite(date.getTime())) {
      previous = null;
      continue;
    }
    const label = format.format(date);
    if (label !== previous) labels.set(message.id, label);
    previous = label;
  }
  return labels;
}
