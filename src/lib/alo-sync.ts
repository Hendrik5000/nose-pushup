import { supabase } from "@/integrations/supabase/client";
import { SUPABASE_BACKEND_SCOPE } from "../integrations/supabase/backendScope";
import {
  cloudEnabled,
  getAloOwner,
  getAloOwnerEpoch,
  readRecords,
  writeRecords,
  type CloudRecord,
} from "@/lib/alo-store";
import { createWorkspaceSyncEngine, parseWorkspaceCloudRecord } from "./alo-sync-engine";
export type { SyncState } from "./alo-sync-engine";
export const SYNC_EVENT = "alo-sync-state";

async function pull(id: string, current: () => boolean) {
  const rows: CloudRecord[] = [];
  const seen = new Set<string>();
  // Supabase defaults to a 1000-row cap. Explicit pagination includes tombstones.
  for (let start = 0; ; start += 500) {
    if (!current()) throw Error("Konto geändert. Abgleich abgebrochen.");
    const { data, error } = await supabase
      .from("alo_records" as never)
      .select("user_id,id,kind,body,revision,deleted,updated_at")
      .eq("user_id", id)
      .order("id")
      .range(start, start + 499);
    if (!current()) throw Error("Konto geändert. Abgleich abgebrochen.");
    if (error)
      throw Error(
        "Cloud nicht verfügbar. Alo-Datenbankmigration prüfen; lokale Daten bleiben erhalten.",
      );
    const page: unknown = data ?? [];
    if (!Array.isArray(page)) throw Error("Ungültige Cloud-Daten. Lokale Daten bleiben erhalten.");
    for (const raw of page) {
      const row = parseWorkspaceCloudRecord(raw, id);
      if (!row || seen.has(row.id))
        throw Error("Ungültige Cloud-Daten. Lokale Daten bleiben erhalten.");
      seen.add(row.id);
      rows.push(row);
    }
    if (page.length < 500) break;
  }
  return rows;
}
const engine = createWorkspaceSyncEngine({
  owner: getAloOwner,
  epoch: getAloOwnerEpoch,
  enabled: (id) => {
    if (!SUPABASE_BACKEND_SCOPE || !cloudEnabled(id)) return false;
    return id === getAloOwner();
  },
  online: () => navigator.onLine,
  session: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw Error("Cloud nicht erreichbar. Lokale Daten bleiben erhalten.");
    const user = data.session?.user;
    return user ? { id: user.id, registered: user.is_anonymous !== true } : null;
  },
  verifiedUser: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw Error("Konto konnte nicht bestätigt werden. Löschung abgebrochen.");
    return data.user ? { id: data.user.id, registered: data.user.is_anonymous !== true } : null;
  },
  pull,
  push: async (expectedOwner, candidate) => {
    const { data, error } = await supabase.rpc(
      "alo_sync_record_for_owner" as never,
      {
        p_expected_user: expectedOwner,
        p_id: candidate.id,
        p_kind: candidate.kind,
        p_body: candidate.body,
        p_deleted: candidate.deleted,
        p_revision: candidate.revision,
      } as never,
    );
    if (error) throw Error("Cloud-Speichern fehlgeschlagen. Änderungen bleiben lokal vorgemerkt.");
    if (data === null) return null;
    const returned: unknown = data;
    if (!Array.isArray(returned) || returned.length > 1)
      throw Error("Cloud-Bestätigung ungültig. Lokal erhalten.");
    if (returned.length === 0) return null;
    const row = parseWorkspaceCloudRecord(returned[0], expectedOwner);
    if (!row) throw Error("Cloud-Bestätigung ungültig. Lokal erhalten.");
    return row;
  },
  erase: async (expectedOwner) => {
    const { error } = await supabase.rpc(
      "alo_erase_workspace_for_owner" as never,
      { p_expected_user: expectedOwner } as never,
    );
    if (error) throw Error("Cloud-Löschung nicht bestätigt; lokale Daten wurden nicht gelöscht.");
  },
  read: readRecords,
  write: (id, records) => writeRecords(id, records, true),
  notify: () => {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(SYNC_EVENT));
  },
});
export const getSyncState = engine.getSyncState;
export const resetSyncState = engine.resetSyncState;
export const syncAlo = engine.sync;
/** Callers must stop automatic sync and confirm the exact destructive operation. */
export async function eraseCloudWorkspace(id: string) {
  if (!SUPABASE_BACKEND_SCOPE)
    throw Error("Cloud-Projekt nicht eindeutig. Löschung abgebrochen.");
  return engine.erase(id);
}
