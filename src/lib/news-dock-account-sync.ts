import {
  sameDockAccountSnapshot,
  validDockAccountSnapshot,
  validLocalNewsDockSnapshot,
  type DockAccountSnapshot,
} from "./dock-account-snapshot";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { SUPABASE_BACKEND_SCOPE } from "../integrations/supabase/backendScope";
import { ALO_PUBLIC_BACKEND } from "../integrations/supabase/publicBackendConfig";

// Flip only in a separately reviewed release after the versioned migration is verified.
export const NEWS_DOCK_V2_ENABLED = false;
export const NEWS_DOCK_KEY = "dock-layout-news-v2";
const LEGACY_KEY = "dock-layout";
const probe: DockAccountSnapshot = {
  pins: ["news"],
  folders: [],
  profiles: { separate: false, phone: null, wide: null, named: [] },
};

type Result = { data: unknown; error: unknown };
type UserResult = {
  data: { user: { id: string; is_anonymous?: boolean } | null } | null;
  error: unknown;
};
export type NewsDockClient = {
  auth: { getUser(): PromiseLike<UserResult> };
  from(table: "alo_account_preferences"): {
    select(columns: "user_id,key,value,revision"): {
      eq(
        column: "user_id",
        owner: string,
      ): {
        in(column: "key", keys: readonly string[]): PromiseLike<Result>;
      };
    };
  };
  rpc(
    name: "alo_valid_news_dock_snapshot",
    args: { snapshot: DockAccountSnapshot },
  ): PromiseLike<Result>;
  rpc(
    name: "alo_save_account_preference",
    args: {
      p_expected_user: string;
      p_key: typeof NEWS_DOCK_KEY;
      p_value: DockAccountSnapshot;
      p_expected_revision: number;
    },
  ): PromiseLike<Result>;
};
export type NewsDockScope = { owner: string | null; epoch: number; backend: string | null };
export type NewsDockDependencies = {
  current(): NewsDockScope;
  client(): Promise<NewsDockClient>;
};
const defaultDependencies: NewsDockDependencies = {
  current: () => ({
    owner: getAloOwner(),
    epoch: getAloOwnerEpoch(),
    backend: ALO_PUBLIC_BACKEND.backend === "supabase" ? SUPABASE_BACKEND_SCOPE : null,
  }),
  client: async () => {
    const { supabase } = await import("../integrations/supabase/client");
    // The versioned validator is intentionally absent from the currently deployed generated types.
    return supabase as unknown as NewsDockClient;
  },
};

type DockRow = { value: DockAccountSnapshot; revision: number };
export type NewsDockPreview = { legacy: DockRow | null; news: DockRow | null };
type FailureStatus =
  | "disabled"
  | "unauthorized"
  | "stale"
  | "busy"
  | "unavailable"
  | "invalid"
  | "conflict"
  | "unconfirmed";
type Failure = { status: FailureStatus };
type ReadResult = Failure | { status: "ready"; preview: NewsDockPreview };
type SaveResult = Failure | { status: "saved"; revision: number };
const revision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function parseRows(data: unknown, owner: string): NewsDockPreview | null {
  if (!Array.isArray(data)) return null;
  const rows: NewsDockPreview = { legacy: null, news: null };
  for (const row of data) {
    if (!record(row) || row.user_id !== owner || !revision(row.revision)) return null;
    if (row.key === LEGACY_KEY && rows.legacy === null && validDockAccountSnapshot(row.value))
      rows.legacy = { value: structuredClone(row.value), revision: row.revision };
    else if (
      row.key === NEWS_DOCK_KEY &&
      rows.news === null &&
      validLocalNewsDockSnapshot(row.value)
    )
      rows.news = { value: structuredClone(row.value), revision: row.revision };
    else return null;
  }
  return rows;
}

/**
 * Staged client only, disabled unless explicitly enabled after the versioned migration is verified.
 * Never writes a device layout, the legacy preference, or a revision/pending storage key.
 * A caller may display the separate layouts and submit an explicitly chosen snapshot against an
 * opaque, most-recent preview. A stale or uncertain result always requires a fresh read.
 */
export function createNewsDockAccountSync(
  owner: string,
  enabled = false,
  dependencies = defaultDependencies,
) {
  const initial = enabled ? { ...dependencies.current() } : null;
  let busy = false;
  let latest: { preview: NewsDockPreview; base: number } | null = null;

  function guard(): Failure | null {
    if (!enabled) return { status: "disabled" };
    if (!owner || !initial || initial.owner !== owner || !initial.backend)
      return { status: "unauthorized" };
    const now = dependencies.current();
    if (now.owner !== owner || now.epoch !== initial.epoch || now.backend !== initial.backend)
      return { status: "stale" };
    return null;
  }

  async function verified(client: NewsDockClient): Promise<Failure | null> {
    const invalid = guard();
    if (invalid) return invalid;
    const result = await client.auth.getUser();
    const wrongScope = guard();
    if (wrongScope) return wrongScope;
    if (result.error) return { status: "unavailable" };
    const user = result.data?.user;
    return user?.id === owner && user.is_anonymous === false ? null : { status: "unauthorized" };
  }

  async function capability(client: NewsDockClient): Promise<Failure | null> {
    const invalid = guard();
    if (invalid) return invalid;
    const result = await client.rpc("alo_valid_news_dock_snapshot", {
      snapshot: structuredClone(probe),
    });
    return guard() ?? (result.error || result.data !== true ? { status: "unavailable" } : null);
  }

  async function fetchRows(client: NewsDockClient): Promise<ReadResult> {
    const invalid = guard();
    if (invalid) return invalid;
    const result = await client
      .from("alo_account_preferences")
      .select("user_id,key,value,revision")
      .eq("user_id", owner)
      .in("key", [LEGACY_KEY, NEWS_DOCK_KEY]);
    const wrongScope = guard();
    if (wrongScope) return wrongScope;
    const preview = result.error ? null : parseRows(result.data, owner);
    if (!preview) return { status: "unavailable" };
    const auth = await verified(client);
    if (auth) return auth;
    return { status: "ready", preview };
  }

  async function read(): Promise<ReadResult> {
    const invalid = guard();
    if (invalid) return invalid;
    if (busy) return { status: "busy" };
    busy = true;
    latest = null;
    try {
      const client = await dependencies.client();
      const auth = await verified(client);
      if (auth) return auth;
      const available = await capability(client);
      if (available) return available;
      const result = await fetchRows(client);
      if (result.status === "ready")
        latest = { preview: result.preview, base: result.preview.news?.revision ?? 0 };
      return result;
    } catch {
      return guard() ?? { status: "unavailable" };
    } finally {
      busy = false;
    }
  }

  async function write(
    preview: NewsDockPreview,
    value: unknown,
    firstAdoption: boolean,
  ): Promise<SaveResult> {
    const invalid = guard();
    if (invalid) return invalid;
    if (busy) return { status: "busy" };
    if (!latest || latest.preview !== preview || (latest.base === 0) !== firstAdoption)
      return { status: "conflict" };
    let chosen: DockAccountSnapshot;
    try {
      if (!validLocalNewsDockSnapshot(value)) return { status: "invalid" };
      chosen = structuredClone(value);
    } catch {
      return { status: "invalid" };
    }
    const base = latest.base;
    // A new decision, including one with an uncertain response, must be based on a new read.
    latest = null;
    busy = true;
    let sent = false;
    try {
      const client = await dependencies.client();
      const auth = await verified(client);
      if (auth) return auth;
      const available = await capability(client);
      if (available) return available;
      const beforeWrite = guard();
      if (beforeWrite) return beforeWrite;
      sent = true;
      const result = await client.rpc("alo_save_account_preference", {
        p_expected_user: owner,
        p_key: NEWS_DOCK_KEY,
        p_value: chosen,
        p_expected_revision: base,
      });
      const wrongScope = guard();
      if (wrongScope) return wrongScope;
      if (result.error) return { status: "unconfirmed" };
      if (result.data === 0) return { status: "conflict" };
      if (!revision(result.data) || result.data !== base + 1) return { status: "unconfirmed" };
      const savedRevision = result.data;
      // Do not claim a save when the acknowledged revision/value cannot be read back.
      const authAfter = await verified(client);
      if (authAfter) return authAfter.status === "stale" ? authAfter : { status: "unconfirmed" };
      const confirmed = await fetchRows(client);
      if (confirmed.status !== "ready")
        return confirmed.status === "stale" ? confirmed : { status: "unconfirmed" };
      const row = confirmed.preview.news;
      if (!row || row.revision !== savedRevision || !sameDockAccountSnapshot(row.value, chosen))
        return { status: "unconfirmed" };
      return { status: "saved", revision: savedRevision };
    } catch {
      return guard() ?? { status: sent ? "unconfirmed" : "unavailable" };
    } finally {
      busy = false;
    }
  }

  /** Recheck the selected account revision immediately before importing to this device.
   * The caller alone owns local persistence; never delete a legacy/local arrangement. */
  async function restore(
    preview: NewsDockPreview,
    apply: (value: DockAccountSnapshot) => boolean,
  ): Promise<Failure | { status: "restored" }> {
    const invalid = guard();
    if (invalid) return invalid;
    if (busy) return { status: "busy" };
    if (!latest || latest.preview !== preview || !preview.news) return { status: "conflict" };
    const selected = structuredClone(preview.news);
    const fresh = await read();
    if (fresh.status !== "ready") return fresh;
    const row = fresh.preview.news;
    if (
      !row ||
      row.revision !== selected.revision ||
      !sameDockAccountSnapshot(row.value, selected.value)
    )
      return { status: "conflict" };
    const beforeApply = guard();
    if (beforeApply) return beforeApply;
    try {
      return apply(structuredClone(row.value)) ? { status: "restored" } : { status: "unconfirmed" };
    } catch {
      return { status: "unconfirmed" };
    }
  }

  return {
    read,
    restore,
    // These are deliberate UI actions, not automatically selected synchronization branches.
    adopt: (preview: NewsDockPreview, chosen: unknown) => write(preview, chosen, true),
    save: (preview: NewsDockPreview, chosen: unknown) => write(preview, chosen, false),
  };
}
