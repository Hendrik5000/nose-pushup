import { arcadeStreak, isScores, totalOf } from "./arcade";
import { bodyToday, validBodyDay } from "./native-body";

const uidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validOwner = (v) => typeof v === "string" && uidPattern.test(v);
const validKind = (kind) => kind === "game" || kind === "duel";
const ROW_LIMIT = 240,
  STORAGE_LIMIT = 16000;
export const arcadeDay = (now = new Date()) => bodyToday(now);
export function validNativeArcadeRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= ROW_LIMIT &&
    rows.every(
      (row) =>
        row &&
        Object.keys(row).length === 3 &&
        validBodyDay(row.day) &&
        validKind(row.kind) &&
        isScores(row.kind, row.scores),
    ) &&
    new Set(rows.map((r) => r.day + "|" + r.kind)).size === rows.length &&
    JSON.stringify(rows).length <= STORAGE_LIMIT
  );
}
export function localArcadeStreak(rows, today) {
  if (!validNativeArcadeRows(rows) || !validBodyDay(today)) return 0;
  return arcadeStreak(
    rows.map((row) => ({ ...row, who: "", id: row.day + "|" + row.kind })),
    today,
  );
}
export function mergeNativeArcadeScore(rows, entry) {
  if (!validNativeArcadeRows(rows) || !validNativeArcadeRows([entry]))
    throw Error("Ungültiges Ergebnis.");
  const old = rows.find((r) => r.day === entry.day && r.kind === entry.kind);
  // One completed duel per day. Replays of the daily game keep the highest score.
  if (old && (entry.kind === "duel" || totalOf(old) >= totalOf(entry))) return rows;
  const next = [...rows.filter((r) => r !== old), { ...entry, scores: [...entry.scores] }];
  if (!validNativeArcadeRows(next))
    throw Error("Geräteliste voll. Bestehende Ergebnisse bleiben erhalten.");
  return next;
}
export function createNativeArcadeStore(storage) {
  const queues = new Map();
  function key(uid) {
    if (!validOwner(uid)) throw Error("Ungültiges Konto.");
    return "tools.arcade." + uid;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  async function get(k) {
    const raw = await storage.getItemAsync(k);
    if (raw === null) return [];
    if (typeof raw !== "string" || raw.length > STORAGE_LIMIT)
      throw Error("Ergebnisse nicht lesbar.");
    let rows;
    try {
      rows = JSON.parse(raw);
    } catch {
      throw Error("Ergebnisse nicht lesbar.");
    }
    if (!validNativeArcadeRows(rows)) throw Error("Ergebnisse nicht lesbar.");
    return rows;
  }
  function queue(uid, current, entry) {
    const k = key(uid);
    const job = (queues.get(k) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        ensure(current);
        const rows = await get(k);
        ensure(current);
        if (!entry) return rows;
        const next = mergeNativeArcadeScore(rows, entry);
        ensure(current);
        if (next !== rows) {
          await storage.setItemAsync(k, JSON.stringify(next));
          ensure(current);
        }
        return next;
      });
    queues.set(k, job);
    const clear = () => {
      if (queues.get(k) === job) queues.delete(k);
    };
    void job.then(clear, clear);
    return job;
  }
  return {
    read: (uid, current) => queue(uid, current),
    record: (uid, current, entry) => queue(uid, current, entry),
  };
}
