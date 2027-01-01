export type Label = { id: string; folder: string; pinned: boolean };
export function readLabels(raw: string | null): Label[] {
  const values: unknown = JSON.parse(raw ?? "[]");
  if (
    !Array.isArray(values) ||
    !values.every(
      (v) =>
        v &&
        typeof v.id === "string" &&
        typeof v.pinned === "boolean" &&
        typeof v.folder === "string" &&
        v.folder.length <= 40,
    )
  )
    throw Error("Ungültige Gesprächsordnung");
  return values;
}
export function organize<T extends { id: string }>(
  sessions: readonly T[],
  labels: readonly Label[],
  folder: string,
) {
  const index = new Map(labels.map((label) => [label.id, label]));
  const pinned = (item: T) => Number(index.get(item.id)?.pinned ?? false);
  return sessions
    .filter((item) => !folder || index.get(item.id)?.folder === folder)
    .sort((a, b) => pinned(b) - pinned(a));
}
export const backgrounds = { plain: "Standard", dusk: "Abendlicht", dots: "Punkte", sea: "Meer" };
export function background(value: unknown) {
  return typeof value === "string" && Object.hasOwn(backgrounds, value)
    ? (value as keyof typeof backgrounds)
    : "plain";
}
