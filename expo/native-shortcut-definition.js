export const SHORTCUT_TARGETS = Object.freeze([
  Object.freeze({ id: "today", label: "Tagesübersicht öffnen" }),
  Object.freeze({ id: "capture", label: "Schnell speichern" }),
  Object.freeze({ id: "search", label: "Überall suchen" }),
  Object.freeze({ id: "collections", label: "Sammlungen öffnen" }),
  Object.freeze({ id: "mira", label: "Mira-Frage vorbereiten" }),
]);
export function validShortcutPayload(row) {
  return (
    !!row &&
    typeof row.title === "string" &&
    row.title.length > 0 &&
    row.title.length <= 100 &&
    row.title === row.title.trim() &&
    !/[\x00-\x1f\x7f]/.test(row.title) &&
    SHORTCUT_TARGETS.some((target) => target.id === row.tag) &&
    typeof row.text === "string" &&
    row.text.length <= 2000 &&
    !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(row.text) &&
    (row.tag === "mira" ? !!row.text.trim() : row.text === "")
  );
}
export function shortcutPayload(title, target, prompt) {
  if (typeof title !== "string" || typeof prompt !== "string") return null;
  const row = { title: title.trim(), tag: target, text: target === "mira" ? prompt : "" };
  return validShortcutPayload(row) ? row : null;
}
export function copyShortcutPayload(row) {
  if (!validShortcutPayload(row)) return null;
  return { ...shortcutPayload(row.title.slice(0, 92).trimEnd() + " (Kopie)", row.tag, row.text) };
}
export function filterShortcuts(rows, search, target) {
  if (
    typeof search !== "string" ||
    search.length > 100 ||
    !(target === "all" || SHORTCUT_TARGETS.some((v) => v.id === target))
  )
    return [];
  const needle = search.trim().toLocaleLowerCase("de");
  return rows.filter(
    (r) =>
      validShortcutPayload(r) &&
      (target === "all" || r.tag === target) &&
      (!needle || r.title.toLocaleLowerCase("de").includes(needle)),
  );
}
export async function executeNativeShortcut({ store, owner, current, row, openTool, openMira }) {
  if (!current() || !validShortcutPayload(row)) return "stale";
  try {
    const found = (await store.read(owner, current)).find((v) => v.id === row.id);
    if (
      !current() ||
      !found ||
      found.version !== row.version ||
      found.title !== row.title ||
      found.tag !== row.tag ||
      found.text !== row.text ||
      !validShortcutPayload(found)
    )
      return "stale";
    if (found.tag === "mira") {
      if (typeof openMira !== "function") return "unavailable";
      return openMira(found.text) === "ready" ? "opened" : "unavailable";
    }
    if (typeof openTool !== "function") return "unavailable";
    openTool(found.tag);
    return "opened";
  } catch {
    return current() ? "failed" : "stale";
  }
}
