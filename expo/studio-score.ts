export function scoreboard(names: string[], rounds: number[][]) {
  if (
    names.length < 2 ||
    names.length > 12 ||
    names.some((n) => !n.trim() || n.length > 40) ||
    new Set(names.map((n) => n.trim().toLowerCase())).size !== names.length
  )
    throw Error("2 bis 12 verschiedene Namen eingeben.");
  if (
    rounds.some(
      (r) =>
        r.length !== names.length || r.some((n) => !Number.isInteger(n) || Math.abs(n) > 99999),
    )
  )
    throw Error("Ganze Punkte von −99999 bis 99999 eingeben.");
  return names
    .map((name, i) => ({ name, total: rounds.reduce((sum, r) => sum + r[i], 0) }))
    .sort((a, b) => b.total - a.total);
}
