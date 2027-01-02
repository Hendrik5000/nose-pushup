export const TODAY_COLUMNS =
  "user_id,id,kind,deleted,title:body->title,done:body->done,due:body->due,priority:body->taskPriority,wait:body->waitUntil";
export const TODAY_LIMIT = 100;
export const TODAY_GROUPS = Object.freeze([
  Object.freeze(["today", "Heute"]),
  Object.freeze(["soon", "Bald"]),
  Object.freeze(["later", "Später"]),
  Object.freeze(["waiting", "Wartend"]),
  Object.freeze(["done", "Erledigt"]),
]);
export function calendarDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function taskDay(value) {
  if (value == null || value === "") return null;
  if (validDate(value)) return value;
  if (
    typeof value !== "string" ||
    value.length > 40 ||
    !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
    !validDate(value.slice(0, 10))
  )
    return null;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? calendarDay(d) : null;
}
function group(row, today) {
  if (row.done) return "done";
  if (row.wait === "manual" || (validDate(row.wait) && row.wait > today)) return "waiting";
  if (!row.day) return "later";
  if (row.day <= today) return "today";
  const week = new Date(today + "T12:00:00");
  week.setDate(week.getDate() + 7);
  return row.day <= calendarDay(week) ? "soon" : "later";
}
const ownerValid = (uid) =>
  typeof uid === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uid);
const titleValid = (v) =>
  typeof v === "string" && !!v.trim() && v.length <= 500 && !/[\x00-\x1f\x7f]/.test(v);
function project(raw) {
  if (
    !titleValid(raw.title) ||
    ![null, true, false].includes(raw.done) ||
    !(raw.due === null || typeof raw.due === "string")
  )
    return null;
  const day = taskDay(raw.due);
  return {
    id: raw.id,
    title: raw.title.trim(),
    done: raw.done === true,
    day,
    unknownDue: !!raw.due && !day,
    priority:
      raw.priority === null
        ? "normal"
        : ["high", "normal", "low"].includes(raw.priority)
          ? raw.priority
          : "unknown",
    wait: raw.wait === "manual" || validDate(raw.wait) ? raw.wait : null,
  };
}
export function normalizeToday(data, owner) {
  if (!ownerValid(owner) || !Array.isArray(data) || data.length > TODAY_LIMIT + 1)
    throw Error("Ungültige Kontodaten");
  if (
    data.some(
      (r) =>
        !r ||
        r.user_id !== owner ||
        r.kind !== "task" ||
        r.deleted !== false ||
        typeof r.id !== "string" ||
        !r.id ||
        r.id.length > 200,
    ) ||
    new Set(data.map((r) => r.id)).size !== data.length
  )
    throw Error("Ungültiger Kontobezug");
  const rows = data.slice(0, TODAY_LIMIT).map(project);
  return {
    rows: rows.filter(Boolean),
    limited: data.length > TODAY_LIMIT,
    invalid: rows.some((r) => !r),
  };
}
export function groupToday(rows, day) {
  if (!validDate(day)) throw Error("Ungültiger Tag");
  const rank = (v) => (v.priority === "high" ? 0 : v.priority === "low" ? 2 : 1);
  return TODAY_GROUPS.map(([id, label]) => ({
    id,
    label,
    rows: rows
      .filter((r) => group(r, day) === id)
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (a.day ?? "9").localeCompare(b.day ?? "9") ||
          a.title.localeCompare(b.title, "de") ||
          a.id.localeCompare(b.id),
      ),
  }));
}
export async function readNativeToday(db, owner, current) {
  const valid = () => ownerValid(owner) && current();
  const sessionMatches = async () => {
    if (!valid()) return false;
    const { data, error } = await db.auth.getSession();
    return (
      valid() &&
      !error &&
      data?.session?.user?.id === owner &&
      data.session.user.is_anonymous !== true
    );
  };
  if (!(await sessionMatches())) throw Error("Konto nicht verfügbar");
  const { data, error } = await db
    .from("alo_records")
    .select(TODAY_COLUMNS)
    .eq("user_id", owner)
    .eq("kind", "task")
    .eq("deleted", false)
    .order("updated_at", { ascending: false })
    .order("id", { ascending: true })
    .range(0, TODAY_LIMIT);
  if (!valid() || error || !(await sessionMatches())) throw Error("Kontodaten nicht verfügbar");
  return normalizeToday(data, owner);
}
