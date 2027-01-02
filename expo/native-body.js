/** A private local body-measurement log. No cloud, health provider or scoring. */
export const BODY_PARTS = Object.freeze([
  "Bauch",
  "Brust",
  "Hüfte",
  "Oberarm",
  "Oberschenkel",
  "Wade",
  "Schultern",
]);
export const BODY_MAX_ROWS = 120;
const STORAGE_LIMIT = 16000;
const uuid = (value) =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const validBodyDay = (day) =>
  typeof day === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;
export const validBodyValue = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 5 && value <= 300;
export const bodyToday = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export function parseBodyValue(text) {
  if (typeof text !== "string" || !/^\d{1,3}(?:[.,]\d{1,2})?$/.test(text.trim())) return null;
  const n = Number(text.trim().replace(",", "."));
  return validBodyValue(n) ? n : null;
}
export function stepBodyValue(value, delta) {
  if (!validBodyValue(value) || ![-0.5, 0.5].includes(delta)) return null;
  return Math.round(Math.min(300, Math.max(5, value + delta)) * 100) / 100;
}
const rowKey = (row) => row.part + "|" + row.day;
export function validBodyRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= BODY_MAX_ROWS &&
    rows.every(
      (row) =>
        row &&
        Object.keys(row).length === 4 &&
        BODY_PARTS.includes(row.part) &&
        validBodyDay(row.day) &&
        validBodyValue(row.cm) &&
        uuid(row.version),
    ) &&
    new Set(rows.map(rowKey)).size === rows.length &&
    new Set(rows.map((row) => row.version)).size === rows.length &&
    JSON.stringify(rows).length <= STORAGE_LIMIT
  );
}
export function changeBodyRows(rows, entry, version, remove = false) {
  if (
    !validBodyRows(rows) ||
    !entry ||
    !BODY_PARTS.includes(entry.part) ||
    !validBodyDay(entry.day) ||
    !validBodyValue(entry.cm) ||
    !uuid(version) ||
    rows.some((row) => row.version === version)
  )
    throw Error("Bitte Datum und Umfang prüfen.");
  const found = rows.find((row) => rowKey(row) === rowKey(entry));
  if (found ? found.version !== entry.version : entry.version !== "" || remove)
    throw Error("Dieser Wert wurde inzwischen geändert. Bitte neu öffnen.");
  const next = rows.filter((row) => rowKey(row) !== rowKey(entry));
  if (!remove) next.push({ part: entry.part, day: entry.day, cm: entry.cm, version });
  next.sort((a, b) => a.day.localeCompare(b.day) || a.part.localeCompare(b.part, "de"));
  if (!validBodyRows(next)) throw Error("Geräteliste voll. Bestehende Werte bleiben unverändert.");
  return next;
}
export function bodyTrend(rows, part) {
  if (!validBodyRows(rows) || !BODY_PARTS.includes(part)) return [];
  const points = rows.filter((row) => row.part === part).sort((a, b) => a.day.localeCompare(b.day));
  if (points.length < 2) return [];
  const values = points.map((row) => row.cm),
    low = Math.min(...values),
    span = Math.max(...values) - low || 1;
  const times = points.map((row) => Date.parse(row.day + "T12:00:00Z")),
    range = times[times.length - 1] - times[0];
  return points.map((row, i) => ({
    day: row.day,
    cm: row.cm,
    x: 10 + (range ? (times[i] - times[0]) / range : i / (points.length - 1)) * 300,
    y: 14 + (1 - (row.cm - low) / span) * 104,
  }));
}
export function closestBodyPoint(points, x) {
  if (!Array.isArray(points) || !points.length || !Number.isFinite(x)) return null;
  return points.reduce(
    (best, p, i) => (Math.abs(p.x - x) < Math.abs(points[best].x - x) ? i : best),
    0,
  );
}
export function createBodyStore(storage) {
  const queues = new Map();
  function key(owner) {
    if (!uuid(owner)) throw Error("Ungültiges Konto.");
    return "tools.body." + owner;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  async function get(storageKey) {
    const raw = await storage.getItemAsync(storageKey);
    if (raw !== null && (typeof raw !== "string" || raw.length > STORAGE_LIMIT))
      throw Error("Gerätedaten nicht lesbar.");
    let rows;
    try {
      rows = raw === null ? [] : JSON.parse(raw);
    } catch {
      throw Error("Gerätedaten nicht lesbar.");
    }
    if (!validBodyRows(rows)) throw Error("Gerätedaten nicht lesbar.");
    return rows;
  }
  function serialize(storageKey, job) {
    const next = (queues.get(storageKey) || Promise.resolve()).catch(() => {}).then(job);
    queues.set(storageKey, next);
    const clear = () => {
      if (queues.get(storageKey) === next) queues.delete(storageKey);
    };
    void next.then(clear, clear);
    return next;
  }
  return {
    read(owner, current) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        return rows;
      });
    },
    change(owner, current, entry, version, remove = false) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        const next = changeBodyRows(rows, entry, version, remove);
        ensure(current);
        await storage.setItemAsync(storageKey, JSON.stringify(next));
        ensure(current);
        return next;
      });
    },
  };
}
