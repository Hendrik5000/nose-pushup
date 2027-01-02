import { historyExercise, loadWorkoutHistory } from "./workout-history";

export const NATIVE_BOSSES = Object.freeze([
  { id: "sofa", name: "Sofa-Schleim", hp: 60, line: "Bleib doch noch liegen!", turn: 0 },
  { id: "golem", name: "Ausreden-Golem", hp: 150, line: "Morgen ist auch noch ein Tag.", turn: 60 },
  { id: "hydra", name: "Snack-Hydra", hp: 300, line: "Nur noch ein Keks.", turn: 130 },
  { id: "frost", name: "Montags-Frost", hp: 500, line: "Viel zu kalt zum Trainieren.", turn: 200 },
  { id: "titan", name: "Muskelkater-Titan", hp: 800, line: "Spürst du das schon?", turn: 260 },
  { id: "drache", name: "Drache der Serie", hp: 1200, line: "Deine Serie gehört mir.", turn: 310 },
]);
const uidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const uuid = (v) => typeof v === "string" && uidPattern.test(v);
const bossOf = (id) => NATIVE_BOSSES.find((b) => b.id === id);
const iso = (v) =>
  typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const validFight = (f) => !!f && Object.keys(f).length === 2 && !!bossOf(f.boss) && iso(f.since);
const initial = () => ({ version: "", active: null, victories: [] });
const proofs = new WeakMap();
export function validNativeBossState(s) {
  return (
    !!s &&
    Object.keys(s).length === 3 &&
    (uuid(s.version) || s.version === "") &&
    Array.isArray(s.victories) &&
    s.victories.length <= NATIVE_BOSSES.length &&
    s.victories.every((id, i) => id === NATIVE_BOSSES[i].id) &&
    (s.active === null ||
      (validFight(s.active) &&
        NATIVE_BOSSES.findIndex((b) => b.id === s.active.boss) <= s.victories.length)) &&
    (s.version !== "" || (s.active === null && s.victories.length === 0))
  );
}
export function summarizeNativeBoss(rows, uid, fight, now) {
  if (
    !uuid(uid) ||
    !validFight(fight) ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime()) ||
    !Array.isArray(rows) ||
    rows.length > 10000
  )
    throw Error("Ungültige Trainingsdaten.");
  const ids = new Set(),
    hits = [];
  const from = Date.parse(fight.since),
    to = now.getTime(),
    hp = bossOf(fight.boss).hp;
  let own = 0,
    ignored = 0;
  if (from > to) throw Error("Kampfzeit nicht lesbar.");
  for (const row of rows) {
    if (
      row?.user_id !== uid ||
      typeof row.id !== "string" ||
      !row.id ||
      row.id.length > 120 ||
      ids.has(row.id) ||
      typeof row.exercise_id !== "string" ||
      !row.exercise_id ||
      row.exercise_id.length > 120 ||
      !Number.isSafeInteger(row.count) ||
      row.count < 0 ||
      typeof row.created_at !== "string" ||
      !Number.isFinite(Date.parse(row.created_at))
    )
      throw Error("Ungültige Trainingsdaten.");
    ids.add(row.id);
    const at = Date.parse(row.created_at);
    if (at < from || at > to) throw Error("Training außerhalb des Kampfzeitraums.");
    const exercise = historyExercise(row.exercise_id);
    if (!exercise.unit) {
      ignored++;
      continue;
    }
    const damage =
      row.exercise_id === "burpee"
        ? row.count * 2
        : exercise.unit === "seconds"
          ? Math.floor(row.count / 3)
          : row.count;
    if (!Number.isSafeInteger(damage) || !Number.isSafeInteger(own + damage))
      throw Error("Ungültige Trefferzahl.");
    if (damage > 0) {
      own += damage;
      hits.push({ id: row.id, name: exercise.name, damage, at: row.created_at });
    }
  }
  hits.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id));
  const damage = Math.min(hp, own);
  return {
    hp,
    own,
    damage,
    left: hp - damage,
    beaten: damage === hp,
    ignored,
    recent: hits.slice(0, 10),
  };
}
const result = (status) => ({ status, summary: null });
export async function readNativeBoss(db, uid, current, fight, now = new Date()) {
  if (!uuid(uid) || !current()) return result("stale");
  if (
    !validFight(fight) ||
    !(now instanceof Date) ||
    !Number.isFinite(now.getTime()) ||
    Date.parse(fight.since) > now.getTime()
  )
    return result("failed");
  if (now.getTime() - Date.parse(fight.since) > 366 * 86400000) return result("expired");
  async function verify() {
    if (!current()) return "stale";
    try {
      const r = await db.auth.getUser();
      if (!current()) return "stale";
      if (r?.error || !r?.data?.user) return "failed";
      if (r.data.user.id !== uid) return "stale";
      return r.data.user.is_anonymous === false ? "ready" : "guest";
    } catch {
      return current() ? "failed" : "stale";
    }
  }
  const before = await verify();
  if (before !== "ready") return result(before);
  let blocked = null;
  try {
    const rows = await loadWorkoutHistory(
      async (from, to) => {
        if (from >= 10000) throw Error("Verlauf zu groß.");
        blocked = await verify();
        if (blocked !== "ready") return { data: null, error: true };
        const response = await db
          .from("workouts")
          .select("id,user_id,created_at,exercise_id,count")
          .eq("user_id", uid)
          .gte("created_at", fight.since)
          .lte("created_at", now.toISOString())
          .order("created_at")
          .order("id")
          .range(from, to);
        if (!Array.isArray(response?.data) || response.data.length > 500)
          return { data: null, error: true };
        return response;
      },
      () => !current(),
    );
    if (!current() || !rows) return result("stale");
    if (blocked !== "ready") return result(blocked || "failed");
    const after = await verify();
    if (after !== "ready") return result(after);
    const summary = summarizeNativeBoss(rows, uid, fight, now);
    if (!current()) return result("stale");
    // A win can only be committed locally from a confirmed read of the same fight.
    const proof = { status: "ready", summary };
    proofs.set(proof, { uid, boss: fight.boss, since: fight.since, beaten: summary.beaten });
    return proof;
  } catch {
    return result(!current() ? "stale" : blocked && blocked !== "ready" ? blocked : "failed");
  }
}
export function createNativeBossStore(storage) {
  const queues = new Map();
  function key(uid) {
    if (!uuid(uid)) throw Error("Ungültiges Konto.");
    return "tools.boss." + uid;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  async function read(k) {
    const raw = await storage.getItemAsync(k);
    if (raw === null) return initial();
    if (typeof raw !== "string" || raw.length > 2000) throw Error("Kampfstand nicht lesbar.");
    let s;
    try {
      s = JSON.parse(raw);
    } catch {
      throw Error("Kampfstand nicht lesbar.");
    }
    if (!validNativeBossState(s)) throw Error("Kampfstand nicht lesbar.");
    return s;
  }
  function queue(uid, current, change) {
    const k = key(uid);
    const job = (queues.get(k) || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        ensure(current);
        const old = await read(k);
        ensure(current);
        if (!change) return old;
        const next = change(old);
        if (!validNativeBossState(next)) throw Error("Ungültiger Kampfstand.");
        ensure(current);
        await storage.setItemAsync(k, JSON.stringify(next));
        ensure(current);
        return next;
      });
    queues.set(k, job);
    const clear = () => {
      if (queues.get(k) === job) queues.delete(k);
    };
    void job.then(clear, clear);
    return job;
  }
  function version(old, expected, next) {
    if (old.version !== expected || !uuid(next) || next === expected)
      throw Error("Kampfstand wurde geändert. Bitte neu öffnen.");
  }
  return {
    read: (uid, current) => queue(uid, current),
    start: (uid, current, expected, boss, now, id) =>
      queue(uid, current, (old) => {
        version(old, expected, id);
        const index = NATIVE_BOSSES.findIndex((b) => b.id === boss);
        if (
          old.active ||
          index < 0 ||
          index > old.victories.length ||
          !(now instanceof Date) ||
          !Number.isFinite(now.getTime())
        )
          throw Error("Kampf kann nicht begonnen werden.");
        return { ...old, version: id, active: { boss, since: now.toISOString() } };
      }),
    abandon: (uid, current, expected, id) =>
      queue(uid, current, (old) => {
        version(old, expected, id);
        if (!old.active) throw Error("Kein aktiver Kampf.");
        return { ...old, version: id, active: null };
      }),
    win: (uid, current, expected, proof, id) =>
      queue(uid, current, (old) => {
        version(old, expected, id);
        const p = proofs.get(proof);
        if (
          !old.active ||
          !p ||
          p.uid !== uid ||
          p.boss !== old.active.boss ||
          p.since !== old.active.since ||
          !p.beaten
        )
          throw Error("Sieg noch nicht bestätigt.");
        const victories = old.victories.includes(p.boss)
          ? old.victories
          : [...old.victories, p.boss];
        return { ...old, version: id, active: null, victories };
      }),
  };
}
