import { parseStepsCsv, parseHealthJson, importWatchRows } from "./watch-file.ts";
import { normalizedDay, importPatch } from "./health-data.ts";

const metrics = ["steps", "active_kcal", "sleep_min"];
const invalid = () => {
  throw Error("Ungültige Uhrendaten");
};

// The Web JSON reader fills omitted fields with zero. Only send fields actually supplied.
function jsonRow(text, now) {
  const raw = JSON.parse(text);
  if (!raw || Array.isArray(raw) || typeof raw !== "object") invalid();
  const parsed = parseHealthJson(text, now);
  if (!parsed) invalid();
  if (Object.hasOwn(raw, "day") && Object.hasOwn(raw, "date")) invalid();
  const date = Object.hasOwn(raw, "day") ? raw.day : raw.date;
  if (
    date !== undefined &&
    (typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(
        date,
      ) ||
      !Number.isFinite(Date.parse(date)))
  )
    invalid();
  const row = { day: normalizedDay(parsed.day) };
  for (const [key, value, aliases] of [
    ["steps", parsed.steps, ["steps", "stepCount", "Steps"]],
    ["active_kcal", parsed.activeKcal, ["active_kcal", "calories", "activeCalories"]],
    ["sleep_min", parsed.sleepMin, ["sleep_min", "sleepHours"]],
  ]) {
    const present = aliases.filter((k) => raw[k] != null);
    if (!present.length) continue;
    const n = raw[present[0]];
    if (
      present.length !== 1 ||
      !["number", "string"].includes(typeof n) ||
      !/^\d+(?:\.\d+)?$/.test(String(n)) ||
      !Number.isFinite(value)
    )
      invalid();
    row[key] = Math.round(value);
  }
  return row;
}
export function watchPreview(input, now = new Date()) {
  if (typeof input !== "string" || !input.trim() || input.length > 131072) invalid();
  const text = input.trim();
  let rows;
  if (text.startsWith("{")) rows = [jsonRow(text, now)];
  else {
    const lines = text
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (/^(date|day|tag|datum)[,;\t]\s*(steps|schritte)$/i.test(lines[0])) lines.shift();
    if (!lines.length) invalid();
    // Reject unrecognised dates instead of attributing them to today.
    for (const line of lines) {
      const parts = line.split(/[,;\t]/).map((s) => s.trim());
      if (parts.length === 1 && lines.length !== 1) invalid();
      if (
        parts.length > 2 ||
        (parts.length === 2 && !/^(?:\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})$/.test(parts[0]))
      )
        invalid();
      const steps = parts.at(-1);
      if (!/^\d+(?: \d{3})*$/.test(steps) || Number(steps.replaceAll(" ", "")) > 200000) invalid();
    }
    rows = parseStepsCsv(lines.join("\n"), now);
    if (rows.length !== lines.length) invalid();
  }
  const days = new Set();
  for (const row of rows) {
    const day = normalizedDay(row.day);
    if (days.has(day)) invalid();
    days.add(day);
    importPatch(
      row,
      metrics.filter((k) => Object.hasOwn(row, k)),
      day,
    );
  }
  return { rows: rows.slice(0, 31), omitted: Math.max(0, rows.length - 31) };
}
export async function saveWatchPreview(db, uid, rows, current) {
  if (!uid || !current() || !rows.length || rows.length > 31) invalid();
  const result = await importWatchRows(rows, async (row) => {
    if (!current()) invalid();
    const day = normalizedDay(row.day);
    const patch = importPatch(
      row,
      metrics.filter((k) => Object.hasOwn(row, k)),
      day,
    );
    const session = await db.auth.getSession();
    if (!current() || session.error || session.data?.session?.user?.id !== uid) invalid();
    const saved = await db
      .from("health_entries")
      .upsert(
        { user_id: uid, day, source: "watch", ...patch },
        { onConflict: "user_id,day", defaultToNull: false },
      )
      .select("day")
      .single();
    if (!current() || saved.error || saved.data?.day !== day) invalid();
  });
  if (!current()) invalid();
  return result;
}
