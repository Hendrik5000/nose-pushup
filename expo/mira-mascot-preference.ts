import type { SpotlightLease } from "./spotlight-scope";

const KEY = "mira-mascot";
type Result = { data: unknown; error: unknown };
type UserResult = {
  data: { user: { id: string; is_anonymous?: boolean } | null } | null;
  error: unknown;
};
export type MascotClient = {
  auth: { getUser(): PromiseLike<UserResult> };
  from(table: "alo_account_preferences"): {
    select(columns: "user_id,key,value,revision"): {
      eq(
        field: "user_id",
        owner: string,
      ): {
        eq(field: "key", key: typeof KEY): { maybeSingle(): PromiseLike<Result> };
      };
    };
  };
  rpc(
    name: "alo_save_account_preference",
    args: {
      p_expected_user: string;
      p_key: typeof KEY;
      p_value: string;
      p_expected_revision: number;
    },
  ): PromiseLike<Result>;
};
type FailureStatus =
  "stale" | "guest" | "unavailable" | "busy" | "invalid" | "conflict" | "unconfirmed";
type Failure = { status: FailureStatus };
type Row = { value: string; revision: number };
type ReadResult = Failure | { status: "ready"; row: Row | null };
type SaveResult = Failure | { status: "saved" };
const safeRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export type MascotDevicePreferences = { mascot: string; scene: boolean; read: boolean };

/** Read the existing owner-specific device key without writing or adopting anything.
 * Retrying after a storage/parse failure leaves the unknown record untouched.
 */
export async function readMascotDevicePreferences(
  storage: { getItemAsync(key: string): PromiseLike<string | null> },
  lease: SpotlightLease,
  owner: string,
  allowedIds: readonly string[],
): Promise<Failure | { status: "ready"; options: MascotDevicePreferences }> {
  const current = () => lease.owner === owner && lease.current();
  if (!current()) return { status: "stale" };
  try {
    const raw = await storage.getItemAsync("alo.preferences." + owner);
    if (!current()) return { status: "stale" };
    const options: unknown = raw ? JSON.parse(raw) : {};
    if (!options || typeof options !== "object" || Array.isArray(options))
      return { status: "unavailable" };
    const record = options as Record<string, unknown>;
    return {
      status: "ready",
      options: {
        mascot:
          typeof record.mascot === "string" && allowedIds.includes(record.mascot)
            ? record.mascot
            : "pixel",
        scene: record.scene !== false,
        read: record.read === true,
      },
    };
  } catch {
    return { status: current() ? "unavailable" : "stale" };
  }
}

/** This controller never reads/writes local preferences. A user selection is the only write path.
 * Each asynchronous step checks the current Native owner lease and the authenticated non-guest user.
 */
export function createMascotAccountPreference(
  client: MascotClient,
  lease: SpotlightLease,
  allowedIds: readonly string[],
) {
  const valid = (value: unknown): value is string =>
    typeof value === "string" && allowedIds.includes(value);
  let base: number | null = null;
  let busy = false;
  const guard = (): Failure | null => (lease.current() ? null : { status: "stale" });

  async function verified(): Promise<Failure | null> {
    const invalid = guard();
    if (invalid) return invalid;
    const response = await client.auth.getUser();
    const wrongScope = guard();
    if (wrongScope) return wrongScope;
    const user = response.data?.user;
    if (response.error || !user) return { status: "unavailable" };
    if (user.id !== lease.owner) return { status: "stale" };
    return user.is_anonymous === false ? null : { status: "guest" };
  }

  async function readRow(): Promise<ReadResult> {
    const auth = await verified();
    if (auth) return auth;
    const response = await client
      .from("alo_account_preferences")
      .select("user_id,key,value,revision")
      .eq("user_id", lease.owner)
      .eq("key", KEY)
      .maybeSingle();
    const invalid = guard();
    if (invalid) return invalid;
    if (response.error) return { status: "unavailable" };
    const again = await verified();
    if (again) return again;
    if (response.data === null) return { status: "ready", row: null };
    const value = response.data as Record<string, unknown> | null;
    if (
      !value ||
      value.user_id !== lease.owner ||
      value.key !== KEY ||
      !valid(value.value) ||
      !safeRevision(value.revision)
    )
      return { status: "unavailable" };
    return { status: "ready", row: { value: value.value, revision: value.revision } };
  }

  async function read(): Promise<ReadResult> {
    const invalid = guard();
    if (invalid) return invalid;
    if (busy) return { status: "busy" };
    busy = true;
    base = null;
    try {
      const result = await readRow();
      const wrongScope = guard();
      if (wrongScope) return wrongScope;
      if (result.status === "ready") base = result.row?.revision ?? 0;
      return result;
    } catch {
      return guard() ?? { status: "unavailable" };
    } finally {
      busy = false;
    }
  }

  async function save(value: unknown): Promise<SaveResult> {
    const invalid = guard();
    if (invalid) return invalid;
    if (!valid(value)) return { status: "invalid" };
    if (busy) return { status: "busy" };
    if (base === null) return { status: "unavailable" };
    busy = true;
    const revision = base;
    // A conflicting or unconfirmed write requires an explicit fresh read, never an automatic retry.
    base = null;
    let sent = false;
    try {
      const auth = await verified();
      if (auth) return auth;
      const beforeWrite = guard();
      if (beforeWrite) return beforeWrite;
      sent = true;
      const response = await client.rpc("alo_save_account_preference", {
        p_expected_user: lease.owner,
        p_key: KEY,
        p_value: value,
        p_expected_revision: revision,
      });
      const wrongScope = guard();
      if (wrongScope) return wrongScope;
      if (response.error) return { status: "unconfirmed" };
      if (response.data === 0) return { status: "conflict" };
      if (!safeRevision(response.data) || response.data !== revision + 1)
        return { status: "unconfirmed" };
      const confirmed = await readRow();
      const after = guard();
      if (after) return after;
      if (
        confirmed.status !== "ready" ||
        confirmed.row?.value !== value ||
        confirmed.row.revision !== response.data
      )
        return { status: "unconfirmed" };
      base = confirmed.row.revision;
      return { status: "saved" };
    } catch {
      return guard() ?? { status: sent ? "unconfirmed" : "unavailable" };
    } finally {
      busy = false;
    }
  }

  return { read, save };
}
