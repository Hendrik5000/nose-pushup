/** Private device-only diary, independent of Health and Mira. */
export const DIARY_LIMIT = 4000;
export const DIARY_COUNT = 30;
const STORAGE_LIMIT = 16000;
export const diaryMoods = Object.freeze([
  [1, "Schwer", "😫"],
  [2, "Mäßig", "😕"],
  [3, "Okay", "😐"],
  [4, "Gut", "🙂"],
  [5, "Top", "🔥"],
]);
export function diaryToday(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
const validDay = (day) =>
  typeof day === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;
const validMood = (value) => value === null || [1, 2, 3, 4, 5].includes(value);
const validText = (value) =>
  typeof value === "string" &&
  value.length <= DIARY_LIMIT &&
  !Array.from(value).some(
    (c) => (c.charCodeAt(0) < 32 && !["\t", "\n", "\r"].includes(c)) || c.charCodeAt(0) === 127,
  );
const validVersion = (value) =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function validDiaryRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= DIARY_COUNT &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 4 &&
        validDay(r.day) &&
        validVersion(r.version) &&
        validMood(r.mood) &&
        validText(r.text) &&
        !!(r.mood || r.text.trim()),
    ) &&
    new Set(rows.map((r) => r.day)).size === rows.length &&
    JSON.stringify(rows).length <= STORAGE_LIMIT
  );
}
export function editDiaryRows(rows, entry, nextVersion, remove = false) {
  if (
    !validDiaryRows(rows) ||
    !entry ||
    !validDay(entry.day) ||
    !validMood(entry.mood) ||
    !validText(entry.text) ||
    !validVersion(nextVersion) ||
    (!remove && !(entry.mood || entry.text.trim()))
  )
    throw Error("Bitte Datum, Stimmung und Text prüfen.");
  const found = rows.find((row) => row.day === entry.day);
  if (found ? found.version !== entry.version : entry.version !== "" || remove)
    throw Error("Dieser Eintrag wurde inzwischen geändert. Bitte neu öffnen.");
  if (found?.version === nextVersion) throw Error("Neue Version erforderlich.");
  const next = rows.filter((row) => row.day !== entry.day);
  if (!remove)
    next.push({ day: entry.day, version: nextVersion, mood: entry.mood, text: entry.text });
  next.sort((a, b) => b.day.localeCompare(a.day));
  if (!validDiaryRows(next))
    throw Error("Lokales Tagebuch voll. Bestehende Einträge bleiben unverändert.");
  return next;
}
export function createDiaryStore(storage) {
  const queues = new Map();
  function key(owner) {
    if (typeof owner !== "string" || !/^[\w.-]{1,80}$/.test(owner))
      throw Error("Ungültiges Konto.");
    return "tools.diary." + owner;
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
    if (!validDiaryRows(rows)) throw Error("Gerätedaten nicht lesbar.");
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
        const next = editDiaryRows(rows, entry, version, remove);
        ensure(current);
        await storage.setItemAsync(storageKey, JSON.stringify(next));
        ensure(current);
        return next;
      });
    },
  };
}
