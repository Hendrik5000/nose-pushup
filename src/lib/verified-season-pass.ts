export type VerifiedSeasonPass = { owner: string; seasonId: string; verifiedEvents: number };
export const FREE_PASS_MILESTONES = [
  { count: 1, title: "Erster Schritt" },
  { count: 3, title: "Dranbleiber" },
  { count: 7, title: "Saison-Routine" },
  { count: 14, title: "Beständigkeit" },
  { count: 30, title: "Saison-Meister" },
] as const;
export function parseVerifiedSeasonPass(
  value: unknown,
  owner: string,
  seasonId: string,
): VerifiedSeasonPass | null {
  if (!value || typeof value !== "object" || !owner || !seasonId) return null;
  const row = value as Record<string, unknown>;
  if (
    row.owner !== owner ||
    row.seasonId !== seasonId ||
    typeof row.verifiedEvents !== "number" ||
    !Number.isSafeInteger(row.verifiedEvents) ||
    row.verifiedEvents < 0
  )
    return null;
  return { owner, seasonId, verifiedEvents: row.verifiedEvents };
}
export function passMilestones(progress: VerifiedSeasonPass) {
  return FREE_PASS_MILESTONES.map((m) => ({ ...m, unlocked: progress.verifiedEvents >= m.count }));
}
