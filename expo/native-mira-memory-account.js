/** Existing private Web memory rows, deliberately loaded only on user action in this Android panel.
 * No provider request, implicit prompt context, local persistence or background sync. */
const TABLE = "mira_memory_notes";
export const MEMORY_MAX = 40;
export const MEMORY_TEXT_MAX = 280;
const uuid = (value) =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const validId = (value) => typeof value === "string" && value.length > 0 && value.length <= 100;
const normalize = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const duplicateKey = (value) => normalize(value).toLowerCase();
const same = (a, b) =>
  a &&
  b &&
  a.id === b.id &&
  a.text === b.text &&
  a.source === b.source &&
  a.createdAt === b.createdAt;
function parseRows(value, owner) {
  if (!Array.isArray(value) || value.length > MEMORY_MAX) return null;
  const seen = new Set(),
    out = [];
  for (const row of value) {
    if (
      !row ||
      row.user_id !== owner ||
      !validId(row.id) ||
      seen.has(row.id) ||
      typeof row.text !== "string" ||
      !row.text.trim() ||
      row.text.length > MEMORY_TEXT_MAX ||
      !["manual", "suggested"].includes(row.source) ||
      typeof row.created_at !== "string" ||
      !Number.isFinite(Date.parse(row.created_at))
    )
      return null;
    seen.add(row.id);
    out.push({ id: row.id, text: row.text, source: row.source, createdAt: row.created_at });
  }
  return out;
}
export function createNativeMiraMemoryAccount(client, lease, newId, now = () => new Date()) {
  const owner = lease.owner,
    epoch = lease.epoch;
  let busy = false,
    snapshot = null;
  const fail = (status) => ({ status });
  const live = () =>
    uuid(owner) && lease.owner === owner && lease.epoch === epoch && lease.current();
  async function verified() {
    if (!live()) return fail("stale");
    const r = await client.auth.getUser();
    if (!live()) return fail("stale");
    const user = r.data?.user;
    if (r.error || !user) return fail("unavailable");
    if (user.id !== owner) return fail("stale");
    return user.is_anonymous === false ? null : fail("guest");
  }
  async function readRows() {
    const auth = await verified();
    if (auth) return auth;
    const r = await client
      .from(TABLE)
      .select("user_id,id,text,source,created_at")
      .eq("user_id", owner)
      .order("created_at", { ascending: false })
      .limit(MEMORY_MAX + 1);
    if (!live()) return fail("stale");
    if (r.error) return fail("unavailable");
    const again = await verified();
    if (again) return again;
    const notes = parseRows(r.data, owner);
    return notes ? { status: "ready", notes } : fail("unavailable");
  }
  function remember(notes) {
    snapshot = notes.map((note) => ({ ...note }));
    return snapshot.map((note) => ({ ...note }));
  }
  async function read() {
    if (!live()) return fail("stale");
    if (busy) return fail("busy");
    busy = true;
    snapshot = null;
    try {
      const r = await readRows();
      if (r.status !== "ready") return r;
      return { status: "ready", notes: remember(r.notes) };
    } catch {
      return fail(live() ? "unavailable" : "stale");
    } finally {
      busy = false;
    }
  }
  async function save(value, original = null) {
    if (!live()) return fail("stale");
    if (busy) return fail("busy");
    const text = normalize(value);
    if (
      !snapshot ||
      !text ||
      text.length > MEMORY_TEXT_MAX ||
      typeof value !== "string" ||
      value.length > MEMORY_TEXT_MAX
    )
      return fail("invalid");
    if (original && !snapshot.some((note) => same(note, original))) return fail("conflict");
    busy = true;
    let sent = false;
    try {
      const recent = await readRows();
      if (recent.status !== "ready") return recent;
      if (original && !recent.notes.some((note) => same(note, original))) {
        snapshot = null;
        return fail("conflict");
      }
      if (!original && recent.notes.length >= MEMORY_MAX) return fail("full");
      if (
        recent.notes.some(
          (note) => note.id !== original?.id && duplicateKey(note.text) === duplicateKey(text),
        )
      )
        return fail("duplicate");
      const note = original
        ? { ...original, text, source: "manual" }
        : { id: newId(), text, source: "manual", createdAt: now().toISOString() };
      if (!validId(note.id) || (!original && recent.notes.some((n) => n.id === note.id)))
        return fail("invalid");
      const auth = await verified();
      if (auth) return auth;
      if (!live()) return fail("stale");
      sent = true;
      snapshot = null;
      const r = await client.rpc("mira_memory_save_for_owner", {
        p_expected_user: owner,
        p_id: note.id,
        p_text: note.text,
        p_source: note.source,
        p_created_at: note.createdAt,
        p_expected_text: original?.text ?? null,
      });
      if (!live()) return fail("stale");
      if (r.error) return fail("unconfirmed");
      if (r.data !== true) return fail("conflict");
      const confirmed = await readRows();
      if (confirmed.status !== "ready") return fail(live() ? "unconfirmed" : "stale");
      if (
        !confirmed.notes.some(
          (n) =>
            n.id === note.id &&
            n.text === note.text &&
            n.source === note.source &&
            Date.parse(n.createdAt) === Date.parse(note.createdAt),
        )
      )
        return fail("unconfirmed");
      return { status: "saved", notes: remember(confirmed.notes) };
    } catch {
      return fail(!live() ? "stale" : sent ? "unconfirmed" : "unavailable");
    } finally {
      busy = false;
    }
  }
  async function remove(original) {
    if (!live()) return fail("stale");
    if (busy) return fail("busy");
    if (!snapshot || !snapshot.some((note) => same(note, original))) return fail("conflict");
    busy = true;
    let sent = false;
    try {
      const recent = await readRows();
      if (recent.status !== "ready") return recent;
      if (!recent.notes.some((note) => same(note, original))) {
        snapshot = null;
        return fail("conflict");
      }
      const auth = await verified();
      if (auth) return auth;
      if (!live()) return fail("stale");
      sent = true;
      snapshot = null;
      const r = await client.rpc("mira_memory_delete_for_owner", {
        p_expected_user: owner,
        p_ids: [original.id],
        p_clear_id: null,
      });
      if (!live()) return fail("stale");
      if (r.error || r.data !== true) return fail("unconfirmed");
      const confirmed = await readRows();
      if (confirmed.status !== "ready" || confirmed.notes.some((note) => note.id === original.id))
        return fail(live() ? "unconfirmed" : "stale");
      return { status: "deleted", notes: remember(confirmed.notes) };
    } catch {
      return fail(!live() ? "stale" : sent ? "unconfirmed" : "unavailable");
    } finally {
      busy = false;
    }
  }
  return {
    read,
    save,
    remove,
    forget: () => {
      snapshot = null;
    },
  };
}
