import { validPrompts } from "./native-prompt-shelf";
const lower = (v) => v.toLocaleLowerCase("de");
export const validFolder = (value) =>
  typeof value === "string" &&
  value.length <= 60 &&
  value === value.trim() &&
  !/[\x00-\x1f\x7f]/.test(value);
export function collectionFolders(rows) {
  if (!validPrompts(rows, "inbox")) throw Error("Gerätedaten nicht lesbar.");
  const counts = new Map();
  for (const row of rows) counts.set(row.tag, (counts.get(row.tag) ?? 0) + 1);
  return [...counts].sort(([a], [b]) => (!a ? -1 : !b ? 1 : a.localeCompare(b, "de")));
}
export function collectionNotes(rows, folder, query, sort) {
  if (
    !validPrompts(rows, "inbox") ||
    !(folder === null || validFolder(folder)) ||
    typeof query !== "string" ||
    query.length > 200 ||
    !["recent", "title"].includes(sort)
  )
    throw Error("Ungültige Sammlungsauswahl.");
  const needle = lower(query.trim());
  const notes = rows.filter(
    (row) =>
      (folder === null || row.tag === folder) &&
      (!needle || [row.title, row.text, row.tag].some((v) => lower(v).includes(needle))),
  );
  return sort === "title"
    ? notes.sort((a, b) => a.title.localeCompare(b.title, "de") || a.id.localeCompare(b.id))
    : notes;
}
export async function moveCollectionNote(store, owner, current, entry, folder, revision) {
  if (!entry || !validFolder(folder) || entry.tag === folder || !current())
    throw Error("Keine Änderung möglich.");
  // The actual shared shelf compares the expected revision inside its owner-scoped queue.
  return store.change(owner, current, { ...entry, tag: folder }, revision);
}
