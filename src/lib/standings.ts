/** Someone in a ranking. `value` is null when the number is not known. */
export type Contender = {
  id: string;
  name: string;
  avatar?: string | null;
  detail?: string;
  value: number | null;
};

/** What is counted, for one and for many: ["Sieg", "Siege"]. */
export type Unit = readonly [one: string, many: string];
export const unitFor = (value: number, [one, many]: Unit) => (Math.abs(value) === 1 ? one : many);

/** The same person has the same colour in every ranking. A turn of the chosen colour, in degrees. */
export function personTurn(id: string): number {
  let sum = 7;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 100_003;
  return (sum % 12) * 30;
}

export type Standing = {
  place: number;
  /** `chase`: someone is ahead. `lead`: first with a distance. `level`: same value as the neighbour. */
  kind: "chase" | "lead" | "level" | "alone";
  gap: number;
  other: Contender | null;
  /** How much of the value ahead is reached, from 0 to 1. */
  share: number;
};

/** Where I stand and what the next place takes. Null when I am not in the list or have no value. */
export function standingOf(people: readonly Contender[], me: string): Standing | null {
  const index = people.findIndex(({ id }) => id === me);
  const mine = people[index]?.value;
  if (mine == null) return null;
  const place = index + 1;
  const other = (index > 0 ? people[index - 1] : people[1]) ?? null;
  if (other?.value == null) return { place, kind: "alone", gap: 0, other: null, share: 1 };
  const gap = Math.abs(other.value - mine);
  if (gap === 0) return { place, kind: "level", gap, other, share: 1 };
  if (index === 0) return { place, kind: "lead", gap, other, share: 1 };
  const share = other.value > 0 ? Math.min(1, Math.max(0, mine / other.value)) : 0;
  return { place, kind: "chase", gap, other, share };
}

/**
 * Whether the first three fit side by side on a small phone. Three very long words do not,
 * and a name is neither torn apart nor cut off, so such a ranking keeps plain rows.
 */
export function podiumFits(people: readonly Pick<Contender, "name">[]): boolean {
  if (people.length < 3) return false;
  const longest = people
    .slice(0, 3)
    .map(({ name }) => Math.max(...name.split(/[\s-]+/).map((word) => word.length)));
  return longest.reduce((sum, length) => sum + Math.max(length, 6), 0) <= 28;
}
