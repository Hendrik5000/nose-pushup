export type RoomPollVote = { tool_id: string; user_id: string; choice: number };
export function validRoomPollOptions(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    value.length > 10 ||
    !value.every(
      (v) =>
        typeof v === "string" &&
        v.trim() &&
        v.trim().length <= 200 &&
        !(
          [...v].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
          /[<>]/.test(v)
        ),
    )
  )
    return null;
  const options = value.map((v) => v.trim());
  if (new Set(options.map((v) => v.toLocaleLowerCase("de-DE"))).size !== options.length)
    return null;
  return options;
}
/** Only validated option indexes and distinct actual voters are counted; ambiguous data is not a zero vote. */
export function roomPollResults(
  toolId: string,
  options: readonly string[],
  votes: readonly RoomPollVote[] | null,
  userId: string,
) {
  if (votes === null) return null;
  const counts = options.map(() => 0);
  const unique = new Map<string, number>();
  const conflicting = new Set<string>();
  let invalid = false;
  for (const vote of votes) {
    if (vote.tool_id !== toolId) continue;
    if (
      typeof vote.user_id !== "string" ||
      !vote.user_id ||
      !Number.isInteger(vote.choice) ||
      vote.choice < 0 ||
      vote.choice >= options.length
    ) {
      invalid = true;
      continue;
    }
    if (unique.has(vote.user_id) && unique.get(vote.user_id) !== vote.choice) {
      conflicting.add(vote.user_id);
      invalid = true;
      continue;
    }
    unique.set(vote.user_id, vote.choice);
  }
  for (const [id, choice] of unique) if (!conflicting.has(id)) counts[choice]++;
  const total = counts.reduce((sum, n) => sum + n, 0);
  return {
    total,
    invalid,
    mine: conflicting.has(userId) ? null : (unique.get(userId) ?? null),
    options: options.map((label, i) => ({
      label,
      choice: i,
      count: counts[i],
      percent: total ? Math.round((counts[i] / total) * 100) : 0,
    })),
  };
}
