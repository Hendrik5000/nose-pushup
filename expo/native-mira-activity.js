const WEEK = 7 * 24 * 60 * 60 * 1000;
const LIMIT = 25;
export const nativeMiraActivityLabels = Object.freeze({
  "shopping-add": "Einkaufsliste ergänzt",
  "countdown-add": "Countdown angelegt",
  "grade-add": "Note eingetragen",
  "cards-add": "Lernkarten gespeichert",
});
function ensure(current) {
  if (!current()) throw Error("Konto gewechselt.");
}
function activityKey(owner) {
  if (typeof owner !== "string" || !/^[\w.-]{1,80}$/.test(owner) || owner === "temp")
    throw Error("Ungültiges Konto.");
  return "mira.activity.v1." + owner;
}
function validEntry(entry) {
  return (
    Array.isArray(entry) &&
    entry.length === 3 &&
    Object.prototype.hasOwnProperty.call(nativeMiraActivityLabels, entry[0]) &&
    Number.isSafeInteger(entry[1]) &&
    entry[1] > 0 &&
    Number.isSafeInteger(entry[2]) &&
    entry[2] >= 1 &&
    entry[2] <= 25
  );
}
export function createNativeMiraActivityStore(storage, now = Date.now) {
  const queues = new Map();
  function serialized(key, job) {
    const next = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(job);
    queues.set(key, next);
    const clear = () => {
      if (queues.get(key) === next) queues.delete(key);
    };
    void next.then(clear, clear);
    return next;
  }
  async function get(key, current, date) {
    ensure(current);
    const raw = await storage.getItemAsync(key);
    ensure(current);
    if (raw !== null && (typeof raw !== "string" || raw.length > 2000))
      throw Error("Aktivitäten nicht lesbar.");
    const entries = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length > LIMIT || !entries.every(validEntry))
      throw Error("Aktivitäten nicht lesbar.");
    return { raw, entries: entries.filter((entry) => entry[1] > date - WEEK && entry[1] <= date) };
  }
  async function save(key, entries, current) {
    ensure(current);
    const value = JSON.stringify(entries);
    await storage.setItemAsync(key, value);
    ensure(current);
    const readback = await storage.getItemAsync(key);
    ensure(current);
    if (readback !== value) throw Error("Aktivitäten nicht bestätigt.");
  }
  return {
    read(owner, current) {
      const key = activityKey(owner);
      return serialized(key, async () => {
        const { raw, entries } = await get(key, current, now());
        if (raw !== null && raw !== JSON.stringify(entries)) await save(key, entries, current);
        ensure(current);
        return entries;
      });
    },
    append(owner, current, kind, count) {
      const key = activityKey(owner);
      return serialized(key, async () => {
        const date = now(),
          entry = [kind, date, count];
        if (!validEntry(entry)) throw Error("Ungültige Aktion.");
        const { entries } = await get(key, current, date);
        await save(key, [entry, ...entries].slice(0, LIMIT), current);
      });
    },
    clear(owner, current) {
      const key = activityKey(owner);
      return serialized(key, () => save(key, [], current));
    },
  };
}
