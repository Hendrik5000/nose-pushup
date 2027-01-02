const KEY = "mira-tempo";
const valid = (value) => ["calm", "normal", "brisk"].includes(value);
const revision = (v) => Number.isSafeInteger(v) && v > 0;
const ownerId = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);

/** Only the existing string-valued account tempo, never a device voice ID.
 * No automatic writes, imports, broad upserts, or conflict retries. */
export function createNativeTempoAccount(client, lease) {
  let base = null,
    busy = false;
  const live = () => ownerId(lease?.owner) && lease.current() === true;
  const failure = (status) => ({ status });
  async function verified() {
    if (!live()) return failure("stale");
    const result = await client.auth.getUser();
    if (!live()) return failure("stale");
    const user = result.data?.user;
    if (result.error || !user) return failure("unavailable");
    if (user.id !== lease.owner) return failure("stale");
    return user.is_anonymous === false ? null : failure("guest");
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
    if (!live()) return failure("stale");
    if (result.error) return failure("unavailable");
    const again = await verified();
    if (again) return again;
    if (result.data === null) return { status: "ready", row: null };
    const row = result.data;
    if (
      !row ||
      row.user_id !== lease.owner ||
      row.key !== KEY ||
      !valid(row.value) ||
      !revision(row.revision)
    )
      return failure("unavailable");
    return { status: "ready", row: { revision: row.revision, value: row.value } };
  }
  async function read() {
    if (!live()) return failure("stale");
    if (busy) return failure("busy");
    busy = true;
    base = null;
    try {
      const result = await readRow();
      if (!live()) return failure("stale");
      if (result.status === "ready")
        base = { revision: result.row?.revision ?? 0, value: result.row?.value ?? null };
      return result;
    } catch {
      return failure(live() ? "unavailable" : "stale");
    } finally {
      busy = false;
    }
  }
  async function save(value, expectedRevision) {
    if (!live()) return failure("stale");
    if (busy) return failure("busy");
    if (!base || base.revision !== expectedRevision || !valid(value)) return failure("invalid");
    const unchanged = base.value === value;
    base = null;
    busy = true;
    let sent = false;
    try {
      if (unchanged) {
        const observed = await readRow();
        if (!live()) return failure("stale");
        if (observed.status !== "ready") return observed;
        if (observed.row?.revision !== expectedRevision || observed.row.value !== value)
          return failure("conflict");
        base = { ...observed.row };
        return { status: "unchanged", row: { ...base } };
      }
      const auth = await verified();
      if (auth) return auth;
      if (!live()) return failure("stale");
      sent = true;
      const result = await client.rpc("alo_save_account_preference", {
        p_expected_user: lease.owner,
        p_key: KEY,
        p_value: value,
        p_expected_revision: expectedRevision,
      });
      if (!live()) return failure("stale");
      if (result.error) return failure("unconfirmed");
      if (result.data === 0) return failure("conflict");
      if (!revision(result.data) || result.data !== expectedRevision + 1)
        return failure("unconfirmed");
      const confirmed = await readRow();
      if (!live()) return failure("stale");
      if (
        confirmed.status !== "ready" ||
        confirmed.row?.revision !== result.data ||
        confirmed.row.value !== value
      )
        return failure("unconfirmed");
      base = { ...confirmed.row };
      return { status: "saved", row: { ...base } };
    } catch {
      return failure(!live() ? "stale" : sent ? "unconfirmed" : "unavailable");
    } finally {
      busy = false;
    }
  }
  return { read, save };
}
