import { mergeRemote, type AloRecord, type CloudRecord } from "./alo-store";

export type SyncState = {
  phase: "local" | "syncing" | "saved" | "offline" | "error" | "conflict";
  message: string;
  at?: string;
};
type Account = { id: string; registered: boolean };
type Scope = { owner: string; epoch: number };
type WorkspaceSyncDeps = {
  owner: () => string | null;
  epoch: () => number;
  enabled: (owner: string) => boolean;
  online: () => boolean;
  session: () => Promise<Account | null>;
  verifiedUser: () => Promise<Account | null>;
  pull: (owner: string, current: () => boolean) => Promise<CloudRecord[]>;
  push: (expectedOwner: string, record: AloRecord) => Promise<CloudRecord | null>;
  erase: (expectedOwner: string) => Promise<void>;
  read: (owner: string) => AloRecord[];
  write: (owner: string, rows: AloRecord[]) => void;
  notify: () => void;
  now?: () => number;
};
const LOCAL: SyncState = { phase: "local", message: "Lokal · nur dieses Gerät" };
const changed = "Konto geändert. Abgleich abgebrochen.";
const RECORD_KINDS = [
  "capture",
  "task",
  "collection",
  "shortcut",
  "mira",
  "draft",
  "note",
] as const;
/** Validate the server's own-account record before it can enter local state.
 * Keep only the known row fields, never incidental database columns. */
export function parseWorkspaceCloudRecord(
  value: unknown,
  expectedOwner: string,
): CloudRecord | null {
  if (!expectedOwner || !value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const revision =
    typeof row.revision === "number"
      ? row.revision
      : typeof row.revision === "string" && /^[1-9][0-9]{0,15}$/.test(row.revision)
        ? Number(row.revision)
        : NaN;
  if (
    row.user_id !== expectedOwner ||
    typeof row.id !== "string" ||
    row.id.length < 1 ||
    row.id.length > 200 ||
    !RECORD_KINDS.includes(row.kind as CloudRecord["kind"]) ||
    !row.body ||
    typeof row.body !== "object" ||
    Array.isArray(row.body) ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    typeof row.deleted !== "boolean" ||
    typeof row.updated_at !== "string" ||
    row.updated_at.length > 100 ||
    !Number.isFinite(Date.parse(row.updated_at))
  )
    return null;
  return {
    id: row.id,
    kind: row.kind as CloudRecord["kind"],
    body: row.body as CloudRecord["body"],
    revision,
    deleted: row.deleted,
    updated_at: row.updated_at,
  };
}

const equivalent = (a: AloRecord, b: AloRecord) =>
  a.id === b.id &&
  a.kind === b.kind &&
  a.revision === b.revision &&
  a.updatedAt === b.updatedAt &&
  a.deleted === b.deleted &&
  JSON.stringify(a.body) === JSON.stringify(b.body);

/** Accept only the acknowledged exact revision. A different tab may already have
 * advanced this record or exposed a conflict while the response was in flight. */
export function acknowledgeWorkspaceWrite(
  current: AloRecord,
  candidate: AloRecord,
  saved: CloudRecord,
): AloRecord {
  if (
    current.id !== candidate.id ||
    current.kind !== candidate.kind ||
    current.revision !== candidate.revision ||
    current.conflict ||
    saved.id !== candidate.id ||
    saved.kind !== candidate.kind ||
    saved.revision !== candidate.revision + 1 ||
    saved.deleted !== candidate.deleted
  )
    return current;
  return {
    ...current,
    revision: saved.revision,
    dirty: !equivalent(current, candidate),
    conflict: undefined,
  };
}

export function createWorkspaceSyncEngine(deps: WorkspaceSyncDeps) {
  let status: { scope: Scope | null; value: SyncState } = { scope: null, value: LOCAL };
  const flights = new Map<string, { scope: Scope; promise: Promise<void> }>();
  const current = ({ owner, epoch }: Scope) => deps.owner() === owner && deps.epoch() === epoch;
  const enabled = (owner: string) => {
    try {
      return deps.enabled(owner);
    } catch {
      return false;
    }
  };
  const allowed = (scope: Scope) => current(scope) && enabled(scope.owner);
  const scopeFor = (owner: string): Scope => ({ owner, epoch: deps.epoch() });
  const scopeKey = ({ owner, epoch }: Scope) => JSON.stringify([owner, epoch]);
  function state(): SyncState {
    return status.scope && current(status.scope) ? status.value : LOCAL;
  }
  function report(scope: Scope, next: SyncState) {
    if (!current(scope)) return;
    status = { scope, value: next };
    deps.notify();
  }
  function reset() {
    const owner = deps.owner();
    status = { scope: owner ? scopeFor(owner) : null, value: LOCAL };
    deps.notify();
  }

  async function runSync(scope: Scope) {
    const id = scope.owner;
    if (!allowed(scope)) return;
    if (!deps.online()) {
      report(scope, { phase: "offline", message: "Offline · Änderungen nur lokal vorgemerkt" });
      return;
    }
    report(scope, { phase: "syncing", message: "Cloud-Abgleich läuft …" });
    try {
      const account = await deps.session();
      if (!allowed(scope)) return;
      if (account?.id !== scope.owner) throw Error(changed);
      if (!account.registered)
        throw Error("Für den Cloud-Abgleich ist ein reguläres Alo-Konto erforderlich.");
      const remote = await deps.pull(id, () => allowed(scope));
      if (!allowed(scope)) return;
      deps.write(id, mergeRemote(deps.read(id), remote));
      const candidates = deps.read(id).filter((r) => r.dirty && !r.conflict);
      for (const candidate of candidates) {
        if (!allowed(scope)) return;
        // Don't submit a stale snapshot if another local edit or conflict is already
        // visible before this record's request begins.
        const live = deps.read(id).find((r) => r.id === candidate.id);
        if (!live || !live.dirty || live.conflict || !equivalent(live, candidate)) continue;
        const saved = await deps.push(id, candidate);
        if (!allowed(scope)) return;
        if (!saved) {
          const latest = await deps.pull(id, () => allowed(scope));
          if (allowed(scope)) deps.write(id, mergeRemote(deps.read(id), latest));
          continue;
        }
        if (
          saved.id !== candidate.id ||
          saved.kind !== candidate.kind ||
          !Number.isSafeInteger(saved.revision) ||
          saved.revision !== candidate.revision + 1 ||
          saved.deleted !== candidate.deleted
        )
          throw Error("Cloud-Bestätigung ungültig. Änderungen bleiben lokal vorgemerkt.");
        deps.write(
          id,
          deps.read(id).map((row) => acknowledgeWorkspaceWrite(row, candidate, saved)),
        );
      }
      if (!allowed(scope)) return;
      const records = deps.read(id);
      const conflicts = records.filter((r) => r.conflict).length;
      report(
        scope,
        conflicts
          ? {
              phase: "conflict",
              message: `${conflicts} Konflikt(e) · Version in Privatsphäre auswählen`,
            }
          : records.some((r) => r.dirty)
            ? { phase: "offline", message: "Weitere lokale Änderungen warten auf Abgleich" }
            : {
                phase: "saved",
                message: "Synchronisiert · Cloud + lokales Gerät",
                at: new Date((deps.now ?? Date.now)()).toISOString(),
              },
      );
    } catch (error) {
      if (allowed(scope))
        report(scope, {
          phase: "error",
          message:
            error instanceof Error ? error.message : "Abgleich fehlgeschlagen. Lokal erhalten.",
        });
    }
  }

  function sync(id: string): Promise<void> {
    const scope = scopeFor(id);
    if (!current(scope)) return Promise.resolve();
    if (!allowed(scope)) {
      report(scope, LOCAL);
      return Promise.resolve();
    }
    const key = scopeKey(scope);
    const existing = flights.get(key);
    if (existing) return existing.promise;
    const promise = Promise.resolve()
      .then(() => runSync(scope))
      .finally(() => {
        if (flights.get(key)?.promise === promise) flights.delete(key);
      });
    flights.set(key, { scope, promise });
    return promise;
  }

  /** Caller disables automatic sync and obtains explicit destructive approval.
   * Wait every still-running request for this owner, even an invalidated epoch,
   * so no queued old-device write can race a user-confirmed wipe. */
  async function erase(id: string) {
    const scope = scopeFor(id);
    const check = () => {
      if (!current(scope))
        throw Error("Konto geändert. Löschstatus im ursprünglichen Konto prüfen.");
      // Unlike background sync, an unreadable consent state is not permission to erase.
      let syncEnabled: boolean;
      try {
        syncEnabled = deps.enabled(id);
      } catch {
        throw Error("Synchronisierungseinstellung nicht lesbar. Löschung abgebrochen.");
      }
      if (syncEnabled)
        throw Error("Bitte vor der Cloud-Löschung die Synchronisierung ausschalten.");
    };
    check();
    await Promise.all(
      [...flights.values()].filter((f) => f.scope.owner === id).map((f) => f.promise),
    );
    check();
    const account = await deps.verifiedUser();
    check();
    if (account?.id !== scope.owner) throw Error("Konto geändert. Löschung abgebrochen.");
    if (!account.registered)
      throw Error("Für die Cloud-Löschung ist ein reguläres Alo-Konto erforderlich.");
    await deps.erase(id);
    check();
    let rows: CloudRecord[];
    try {
      rows = await deps.pull(id, () => current(scope) && !deps.enabled(id));
    } catch {
      throw Error(
        "Cloud-Löschung wurde angefordert; lokale Kopie noch nicht bestätigt. Bitte erneut prüfen.",
      );
    }
    check();
    deps.write(id, mergeRemote([], rows));
  }

  return { sync, erase, getSyncState: state, resetSyncState: reset };
}
