// Existing Web profile-look contract; never import a legacy device choice into the account.
export const DEFAULT_PROFILE_LOOK = Object.freeze({
  banner: 0,
  frame: false,
  place: 50,
  picture: "",
});
const KEY = "profile-look";
export function validProfileLook(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 4 &&
    ["banner", "frame", "place", "picture"].every((key) => Object.hasOwn(value, key)) &&
    typeof value.frame === "boolean" &&
    Number.isFinite(value.place) &&
    value.place >= 0 &&
    value.place <= 100 &&
    typeof value.picture === "string" &&
    value.picture.length <= 600000 &&
    (value.picture === "" ||
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.picture)) &&
    ((value.banner === "own" && value.picture !== "") ||
      (Number.isInteger(value.banner) && value.banner >= 0 && value.banner < 6))
  );
}
const safeRevision = (value) => Number.isSafeInteger(value) && value > 0;
const sameLook = (a, b) =>
  validProfileLook(a) &&
  validProfileLook(b) &&
  ["banner", "frame", "place", "picture"].every((key) => a[key] === b[key]);

// CSS background-size: cover and background-position: 50% {place}%.
export function bannerCrop(w, h, iw, ih, place) {
  if (![w, h, iw, ih].every((v) => Number.isFinite(v) && v > 0) || !Number.isFinite(place))
    return null;
  const scale = Math.max(w / iw, h / ih);
  return {
    width: iw * scale,
    height: ih * scale,
    left: (w - iw * scale) / 2,
    top: ((h - ih * scale) * Math.max(0, Math.min(100, place))) / 100,
  };
}

export function createProfileLookAccount(client, lease) {
  let base = null,
    busy = false;
  const current = () => lease?.current() === true;
  const fail = (status) => ({ status });
  async function verified() {
    if (!current()) return fail("stale");
    const result = await client.auth.getUser();
    if (!current()) return fail("stale");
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
    if (!current()) return fail("stale");
    if (result.error) return fail("unavailable");
    const again = await verified();
    if (again) return again;
    if (result.data === null) return { status: "ready", row: null };
    const row = result.data;
    if (
      !row ||
      row.user_id !== lease.owner ||
      row.key !== KEY ||
      !safeRevision(row.revision) ||
      !validProfileLook(row.value)
    )
      return fail("unavailable");
    return { status: "ready", row: { revision: row.revision, value: { ...row.value } } };
  }
  async function read() {
    if (!current()) return fail("stale");
    if (busy) return fail("busy");
    busy = true;
    base = null;
    try {
      const result = await readRow();
      if (!current()) return fail("stale");
      if (result.status === "ready") {
        base = {
          revision: result.row?.revision ?? 0,
          value: { ...(result.row?.value ?? DEFAULT_PROFILE_LOOK) },
        };
      }
      return result;
    } catch {
      return fail(current() ? "unavailable" : "stale");
    } finally {
      busy = false;
    }
  }
  // Accept only supported explicit cosmetic actions. Keep the existing private picture
  // byte-for-byte; never accept an arbitrary image, URI or legacy value from the device.
  async function save(change) {
    if (!current()) return fail("stale");
    if (busy) return fail("busy");
    if (!base) return fail("unavailable");
    if (
      !change ||
      typeof change !== "object" ||
      Object.keys(change).length !== 1 ||
      !Object.keys(change).every((key) => ["banner", "frame", "place"].includes(key))
    )
      return fail("invalid");
    const next = { ...base.value, ...change };
    if (!validProfileLook(next)) return fail("invalid");
    const revision = base.revision;
    base = null;
    busy = true;
    let sent = false;
    try {
      const auth = await verified();
      if (auth) return auth;
      if (!current()) return fail("stale");
      sent = true;
      // The exact existing security-invoker RPC checks auth.uid against p_expected_user
      // and the previous revision atomically. No direct update or upsert fallback.
      const result = await client.rpc("alo_save_account_preference", {
        p_expected_user: lease.owner,
        p_key: KEY,
        p_value: next,
        p_expected_revision: revision,
      });
      if (!current()) return fail("stale");
      if (result.error) return fail("unconfirmed");
      if (result.data === 0) return fail("conflict");
      if (!safeRevision(result.data) || result.data !== revision + 1) return fail("unconfirmed");
      const confirmed = await readRow();
      if (!current()) return fail("stale");
      if (
        confirmed.status !== "ready" ||
        confirmed.row?.revision !== result.data ||
        !sameLook(confirmed.row.value, next)
      )
        return fail("unconfirmed");
      base = { revision: confirmed.row.revision, value: { ...confirmed.row.value } };
      return { status: "saved", value: { ...base.value } };
    } catch {
      return fail(!current() ? "stale" : sent ? "unconfirmed" : "unavailable");
    } finally {
      busy = false;
    }
  }
  return { read, save };
}
