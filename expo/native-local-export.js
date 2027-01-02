// Fixed private local tool domains; never enumerate SecureStore or read API keys.
export const LOCAL_DAILY_EXPORT_AREAS = Object.freeze([
  { id: "shopping", label: "Einkaufsliste" },
  { id: "countdown", label: "Countdowns" },
  { id: "grades", label: "Noten" },
  { id: "cards", label: "Lernkarten" },
  { id: "race", label: "Rennzeiten" },
  { id: "score", label: "Punktetafel" },
  { id: "study", label: "Lernzeiten" },
  { id: "freetime", label: "Freie Zeit" },
]);
export const LOCAL_EXPORT_AREAS = Object.freeze([
  { id: "prompts", label: "Mira Prompt-Regal" },
  { id: "travel", label: "Offline-Reisemappe" },
  { id: "inbox", label: "Sharebox" },
  { id: "shortcuts", label: "Schnellaktionen" },
  { id: "body", label: "Körpermaße" },
  { id: "food", label: "Essen-Tagebuch" },
  ...LOCAL_DAILY_EXPORT_AREAS,
]);
const LIMIT = 150_000;
const ownerId = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export function validLocalExportSelection(ids) {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= LOCAL_EXPORT_AREAS.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => LOCAL_EXPORT_AREAS.some((area) => area.id === id))
  );
}
export async function collectNativeLocalExport({
  uid,
  current,
  ids,
  readers,
  now = () => new Date(),
}) {
  if (!ownerId(uid) || !current() || !validLocalExportSelection(ids)) return null;
  const selection = LOCAL_EXPORT_AREAS.filter((area) => ids.includes(area.id));
  const results = [];
  for (const area of selection) {
    if (!current()) return null;
    try {
      const rows = await readers[area.id](uid, current);
      if (!current()) return null;
      if (!Array.isArray(rows)) throw Error("Ungültige Daten");
      results.push({ id: area.id, label: area.label, ok: true, rows });
    } catch {
      if (!current()) return null;
      results.push({ id: area.id, label: area.label, ok: false });
    }
  }
  if (!current()) return null;
  const summary = results.map((r) => ({
    id: r.id,
    label: r.label,
    ok: r.ok,
    count: r.ok ? r.rows.length : null,
  }));
  const payload = JSON.stringify(
    {
      format: "alo-native-local-tools-v1",
      exportedAt: now().toISOString(),
      scope: "selected-device-local-tools-only",
      areas: results.map((r) =>
        r.ok ? { id: r.id, rows: r.rows } : { id: r.id, unavailable: true },
      ),
    },
    null,
    2,
  );
  if (payload.length > LIMIT) throw Error("Export zu groß. Bitte weniger Bereiche auswählen.");
  if (!current()) return null;
  return { uid, ids: selection.map((a) => a.id), summary, payload };
}
export function localExportShareable(result, uid, current, ids) {
  return (
    !!result &&
    current() &&
    result.uid === uid &&
    validLocalExportSelection(ids) &&
    ids.length === result.ids.length &&
    ids.every((id) => result.ids.includes(id)) &&
    result.summary.some((r) => r.ok) &&
    typeof result.payload === "string" &&
    result.payload.length > 0 &&
    result.payload.length <= LIMIT
  );
}
