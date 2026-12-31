/** Keep the version on which an offline edit was originally based. A newly
 * observed remote revision is not permission to overwrite another device. */
export function preferenceEditBase(
  pending: { baseRevision: number | null } | null,
  observed: number | null,
  explicitResolution = false,
): number | null {
  return !explicitResolution && pending !== null ? pending.baseRevision : observed;
}

/** A successful write may advance newer edits from its own original base, not
 * another tab's separately observed or explicitly resolved version. */
export function preferenceBaseAfterOwnWrite(
  latest: number | null,
  sent: { baseRevision: number | null } | null,
  expected: number,
  committed: number,
): number | null {
  return latest === (sent === null ? expected : sent.baseRevision) ? committed : latest;
}
