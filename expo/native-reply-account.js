import { isMiraReplyPreferences, normalizeMiraReplyPreferences } from "./mira-reply-preferences";
const KEY = "mira-reply";
const ownerId = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const revision = (v) => Number.isSafeInteger(v) && v > 0;
export const sameMiraReply = (a, b) =>
  isMiraReplyPreferences(a) &&
  isMiraReplyPreferences(b) &&
  ["length", "language", "address", "tone"].every((k) => a[k] === b[k]);

/** Use only the existing versioned account preference. No fallback to a broad
 * upsert, no background fetch or implicit import, and no guest or other owner. */
export function createNativeReplyAccount(client, lease) {
  let base = null,
    busy = false;
  const live = () => ownerId(lease?.owner) && lease.current() === true;
  const fail = (status) => ({ status });
  async function verified() {
    if (!live()) return fail("stale");
    const result = await client.auth.getUser();
    if (!live()) return fail("stale");
    const user = result.data?.user;
    if (result.error || !user) return fail("unavailable");
    if (user.id !== lease.owner) return fail("stale");
    return user.is_anonymous === false ? null : fail("guest");
  }
  async function readRow() {
    const auth = await verified();
    if (auth) return auth;
    const result = await client
      .from("alo_account_preferences")
      .select("user_id,key,value,revision")
      .eq("user_id", lease.owner)
      .eq("key", KEY)
      .maybeSingle();
    if (!live()) return fail("stale");
    if (result.error) return fail("unavailable");
    const again = await verified();
    if (again) return again;
    if (result.data === null) return { status: "ready", row: null };
    const row = result.data;
    if (
      !row ||
      row.user_id !== lease.owner ||
      row.key !== KEY ||
      !revision(row.revision) ||
      !isMiraReplyPreferences(row.value)
    )
      return fail("unavailable");
    return {
      status: "ready",
      row: { revision: row.revision, value: { ...row.value } },
    };
  }
  async function read() {
    if (!live()) return fail("stale");
    if (busy) return fail("busy");
    busy = true;
    base = null;
    try {
      const result = await readRow();
      if (!live()) return fail("stale");
      if (result.status === "ready")
        base = {
          revision: result.row?.revision ?? 0,
          value: result.row?.value ?? null,
        };
      return result;
    } catch {
      return fail(live() ? "unavailable" : "stale");
    } finally {
      busy = false;
    }
  }
  async function save(value, expectedRevision) {
    if (!live()) return fail("stale");
    if (busy) return fail("busy");
    if (!base || base.revision !== expectedRevision || !isMiraReplyPreferences(value))
      return fail("invalid");
    const next = normalizeMiraReplyPreferences(value);
    const unchanged = base.value && sameMiraReply(base.value, next);
    base = null;
    busy = true;
    let sent = false;
    try {
      if (unchanged) {
        const observed = await readRow();
        if (!live()) return fail("stale");
        if (observed.status !== "ready") return observed;
        if (observed.row?.revision !== expectedRevision || !sameMiraReply(observed.row.value, next))
          return fail("conflict");
        base = {
          revision: observed.row.revision,
          value: { ...observed.row.value },
        };
        return {
          status: "unchanged",
          row: { revision: base.revision, value: { ...base.value } },
        };
      }
      const auth = await verified();
      if (auth) return auth;
      if (!live()) return fail("stale");
      sent = true;
      const result = await client.rpc("alo_save_account_preference", {
        p_expected_user: lease.owner,
        p_key: KEY,
        p_value: next,
        p_expected_revision: expectedRevision,
      });
      if (!live()) return fail("stale");
      if (result.error) return fail("unconfirmed");
      if (result.data === 0) return fail("conflict");
      if (!revision(result.data) || result.data !== expectedRevision + 1)
        return fail("unconfirmed");
      const confirmed = await readRow();
      if (!live()) return fail("stale");
      if (
        confirmed.status !== "ready" ||
        confirmed.row?.revision !== result.data ||
        !sameMiraReply(confirmed.row.value, next)
      )
        return fail("unconfirmed");
      base = {
        revision: confirmed.row.revision,
        value: { ...confirmed.row.value },
      };
      return {
        status: "saved",
        row: { revision: base.revision, value: { ...base.value } },
      };
    } catch {
      return fail(!live() ? "stale" : sent ? "unconfirmed" : "unavailable");
    } finally {
      busy = false;
    }
  }
  return { read, save };
}
