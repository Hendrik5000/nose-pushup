/** Device-only time capsules. The device calendar is not a trusted time-lock. */
export const CAPSULE_LIMIT = 4000;
const STORAGE_LIMIT = 16000,
  COUNT_LIMIT = 25;
export const capsuleTimes = [
  ["month", "In einem Monat"],
  ["half", "In sechs Monaten"],
  ["year", "In einem Jahr"],
  ["own", "Eigener Tag"],
];
export function localCapsuleDay(d = new Date()) {
  return [
    String(d.getFullYear()).padStart(4, "0"),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const validCapsuleDay = (day) =>
  typeof day === "string" &&
  /^20\d\d-\d\d-\d\d$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;
const validId = (id) =>
  typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
const validText = (text) =>
  typeof text === "string" &&
  !!text.trim() &&
  text.length <= CAPSULE_LIMIT &&
  !Array.from(text).some(
    (c) => (c.charCodeAt(0) < 32 && !["\t", "\n", "\r"].includes(c)) || c.charCodeAt(0) === 127,
  );
export function capsuleDate(time, today) {
  if (!validCapsuleDay(today) || !["month", "half", "year"].includes(time)) return "";
  const [year, month, day] = today.split("-").map(Number);
  const later = month - 1 + { month: 1, half: 6, year: 12 }[time];
  const last = new Date(Date.UTC(year, later + 1, 0)).getUTCDate();
  const next = new Date(Date.UTC(year, later, Math.min(day, last))).toISOString().slice(0, 10);
  return validCapsuleDay(next) ? next : "";
}
export function capsuleState(row, today) {
  if (!validCapsuleDay(today)) return { id: "waiting", text: "Datum prüfen" };
  if (row.opened) return { id: "opened", text: "Noch einmal lesen" };
  const days = (Date.parse(row.opens + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) / 86400000;
  return days <= 0
    ? { id: "ready", text: "Jetzt öffnen" }
    : { id: "waiting", text: days === 1 ? "Noch 1 Tag" : "Noch " + days + " Tage" };
}
function validRows(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= COUNT_LIMIT &&
    rows.every(
      (r) =>
        r &&
        Object.keys(r).length === 5 &&
        validId(r.id) &&
        validText(r.text) &&
        validCapsuleDay(r.written) &&
        validCapsuleDay(r.opens) &&
        r.opens > r.written &&
        (r.opened === "" || (validCapsuleDay(r.opened) && r.opened >= r.opens)),
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length &&
    JSON.stringify(rows).length <= STORAGE_LIMIT
  );
}
const summaries = (rows) =>
  rows
    .map(({ id, written, opens, opened }) => ({ id, written, opens, opened }))
    .sort((a, b) => a.opens.localeCompare(b.opens) || a.id.localeCompare(b.id));
export function createCapsuleStore(storage, now = localCapsuleDay) {
  const queues = new Map(),
    undo = new Map();
  function key(owner) {
    if (typeof owner !== "string" || !/^[\w.-]{1,80}$/.test(owner))
      throw Error("Ungültiges Konto.");
    return "tools.capsule." + owner;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  function day() {
    const value = now();
    if (!validCapsuleDay(value)) throw Error("Bitte das Gerätedatum prüfen.");
    return value;
  }
  async function get(k) {
    const raw = await storage.getItemAsync(k);
    if (raw !== null && (typeof raw !== "string" || raw.length > STORAGE_LIMIT))
      throw Error("Gerätedaten nicht lesbar.");
    let rows;
    try {
      rows = raw === null ? [] : JSON.parse(raw);
    } catch {
      throw Error("Gerätedaten nicht lesbar.");
    }
    if (!validRows(rows)) throw Error("Gerätedaten nicht lesbar.");
    return rows;
  }
  async function save(k, rows, current) {
    if (!validRows(rows))
      throw Error("Lokaler Speicher voll oder ungültig. Bestehende Kapseln bleiben unverändert.");
    ensure(current);
    await storage.setItemAsync(k, JSON.stringify(rows));
    ensure(current);
  }
  function run(owner, current, action) {
    const k = key(owner);
    const next = (queues.get(k) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        ensure(current);
        const rows = await get(k);
        ensure(current);
        return action(k, rows);
      });
    queues.set(k, next);
    const clear = () => {
      if (queues.get(k) === next) queues.delete(k);
    };
    void next.then(clear, clear);
    return next;
  }
  return {
    read(owner, current) {
      return run(owner, current, (_, rows) => summaries(rows));
    },
    seal(owner, current, { id, text, opens, written }) {
      return run(owner, current, async (k, rows) => {
        if (
          !validId(id) ||
          !validText(text) ||
          !validCapsuleDay(opens) ||
          written !== day() ||
          opens <= written ||
          rows.some((r) => r.id === id)
        )
          throw Error("Bitte Nachricht und zukünftiges Datum prüfen.");
        const next = [...rows, { id, text: text.trim(), written, opens, opened: "" }];
        await save(k, next, current);
        return summaries(next);
      });
    },
    open(owner, current, id) {
      return run(owner, current, async (k, rows) => {
        const row = rows.find((r) => r.id === id),
          today = day();
        if (!row || capsuleState(row, today).id === "waiting")
          throw Error("Diese Kapsel ist noch verschlossen oder nicht vorhanden.");
        if (!row.opened) {
          const next = rows.map((r) => (r.id === id ? { ...r, opened: today } : r));
          await save(k, next, current);
          return { rows: summaries(next), letter: { written: row.written, text: row.text } };
        }
        ensure(current);
        return { rows: summaries(rows), letter: { written: row.written, text: row.text } };
      });
    },
    remove(owner, current, id) {
      return run(owner, current, async (k, rows) => {
        const row = rows.find((r) => r.id === id);
        if (!row) throw Error("Kapsel nicht vorhanden.");
        const next = rows.filter((r) => r.id !== id);
        await save(k, next, current);
        // Keep only an opaque token in the view. Text never returned to the list.
        undo.set(k, { row, current });
        return summaries(next);
      });
    },
    restore(owner, current, id) {
      return run(owner, current, async (k, rows) => {
        const entry = undo.get(k);
        if (!entry || entry.row.id !== id || !entry.current() || rows.some((r) => r.id === id))
          throw Error("Rückgängig nicht mehr verfügbar.");
        const next = [...rows, entry.row];
        await save(k, next, current);
        undo.delete(k);
        return summaries(next);
      });
    },
    clearUndo(owner) {
      undo.delete(key(owner));
    },
  };
}
