/**
 * Optional cloud sync for Mira's opt-in long-term memory. Local-first:
 * local notes stay untouched unless a full pull-merge-push cycle succeeds,
 * and a failed sync never blocks the memory feature. Requires the
 * mira_memory_notes table (supabase/migrations/20261129120000_mira_memory_
 * sync.sql); until it is applied, sync reports "local-only" and everything
 * keeps working on this device only.
 */

import {
  isMiraMemoryEnabled,
  loadMiraMemoryNotes,
  saveMiraMemoryNotes,
  type MiraMemoryNote,
} from "./mira-memory";
import { getAloOwner, getAloOwnerEpoch } from "./alo-store";

export const MIRA_MEMORY_TABLE = "mira_memory_notes";
export const MIRA_MEMORY_MAX_NOTES = 40;

export type MiraMemorySyncStatus = "synced" | "local-only" | "error";

export type MiraMemoryDbError = {
  message?: string;
  code?: string;
} | null;

export type MiraMemoryRow = {
  id: string;
  text: string;
  source?: string;
  created_at: string;
};

export type MiraMemoryRowInsert = {
  id: string;
  user_id: string;
  text: string;
  source: string;
  created_at: string;
};

export type MiraMemorySyncResult = {
  status: MiraMemorySyncStatus;
  notes: MiraMemoryNote[];
  pushed: number;
  pulled: number;
  reason: string;
};

type MiraMemoryDelete = PromiseLike<{ error: MiraMemoryDbError }> & {
  eq: (column: string, value: string) => MiraMemoryDelete;
};

export type MiraMemorySupabase = {
  rpc: (
    name: "mira_memory_save_for_owner",
    args: {
      p_expected_user: string;
      p_id: string;
      p_text: string;
      p_source: string;
      p_created_at: string;
      p_expected_text: string | null;
    },
  ) => PromiseLike<{ data: boolean | null; error: MiraMemoryDbError }>;
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => PromiseLike<{
        data: MiraMemoryRow[] | null;
        error: MiraMemoryDbError;
      }>;
    };
    delete: () => {
      eq: (column: string, value: string) => MiraMemoryDelete;
    };
  };
};

/**
 * Adapter for the real Supabase client: its builder generics are too deep for
 * structural type checking, so call sites wrap it once with this helper.
 */
export function asMiraMemorySupabase(client: unknown): MiraMemorySupabase {
  return client as MiraMemorySupabase;
}

export type MiraMemorySyncOptions = {
  loadNotes?: (userId?: string | null) => MiraMemoryNote[];
  saveNotes?: (notes: MiraMemoryNote[], userId?: string | null) => void;
  isEnabled?: (userId?: string | null) => boolean;
  current?: () => boolean;
};

export function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ((error as { code?: string }).code === "42P01") return true;
  const message = String((error as { message?: string }).message ?? "");
  return message.includes("does not exist") || message.includes("Could not find the table");
}

function errorText(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message);
  }
  return String(error);
}

function normalizeNoteText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function mergeMiraMemoryNotes(
  local: MiraMemoryNote[],
  remote: MiraMemoryNote[],
): { notes: MiraMemoryNote[]; pulled: number } {
  const byId = new Map<string, MiraMemoryNote>();
  for (const note of [...remote, ...local]) {
    byId.set(note.id, note);
  }
  const byText = new Map<string, MiraMemoryNote>();
  for (const note of byId.values()) {
    const key = normalizeNoteText(note.text);
    const existing = byText.get(key);
    if (!existing || existing.createdAt > note.createdAt) {
      byText.set(key, note);
    }
  }
  const notes = [...byText.values()]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, MIRA_MEMORY_MAX_NOTES);
  const localIds = new Set(local.map((n) => n.id));
  const pulled = remote.filter((n) => {
    const kept = byText.get(normalizeNoteText(n.text));
    return kept?.id === n.id && !localIds.has(n.id);
  }).length;
  return { notes, pulled };
}

function rowToNote(row: MiraMemoryRow): MiraMemoryNote {
  return {
    id: String(row.id),
    text: String(row.text),
    createdAt: String(row.created_at),
    source: row.source === "suggested" ? "suggested" : "manual",
  };
}

function noteToRow(note: MiraMemoryNote, userId: string): MiraMemoryRowInsert {
  return {
    id: note.id,
    user_id: userId,
    text: note.text,
    source: note.source,
    created_at: note.createdAt,
  };
}

function currentAccount(userId: string | null | undefined) {
  const epoch = getAloOwnerEpoch();
  return () => !!userId && getAloOwner() === userId && getAloOwnerEpoch() === epoch;
}

async function saveNoteRemote(
  client: MiraMemorySupabase,
  userId: string,
  note: MiraMemoryNote,
  expectedText: string | null = null,
) {
  const row = noteToRow(note, userId);
  return client.rpc("mira_memory_save_for_owner", {
    p_expected_user: userId,
    p_id: row.id,
    p_text: row.text,
    p_source: row.source,
    p_created_at: row.created_at,
    p_expected_text: expectedText,
  });
}

export async function syncMiraMemoryNotes(
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
  options: MiraMemorySyncOptions = {},
): Promise<MiraMemorySyncResult> {
  const load = options.loadNotes ?? loadMiraMemoryNotes;
  const save = options.saveNotes ?? saveMiraMemoryNotes;
  const isEnabled = options.isEnabled ?? isMiraMemoryEnabled;
  const current = options.current ?? currentAccount(userId);
  if (userId && !current())
    return { status: "local-only", notes: [], pushed: 0, pulled: 0, reason: "Konto gewechselt." };
  const local = userId ? load(userId) : [];
  const snapshot = JSON.stringify(local);
  const stillCurrent = () => {
    try {
      return current() && isEnabled(userId) && JSON.stringify(load(userId)) === snapshot;
    } catch {
      return false;
    }
  };
  const changed = (): MiraMemorySyncResult => ({
    status: "local-only",
    notes: current() ? load(userId) : [],
    pushed: 0,
    pulled: 0,
    reason: "Konto oder Gedächtnis geändert; älteren Abgleich verworfen.",
  });
  const localOnly = (reason: string): MiraMemorySyncResult => ({
    status: "local-only",
    notes: local,
    pushed: 0,
    pulled: 0,
    reason,
  });
  if (!userId || !client) {
    return localOnly("Kein angemeldetes Konto oder kein Datenbank-Client.");
  }
  try {
    if (!isEnabled(userId)) return localOnly("Gedächtnis ist aus.");
  } catch {
    return localOnly("Lokales Gedächtnis nicht verfügbar.");
  }
  if (!stillCurrent()) return changed();

  let pull: { data: MiraMemoryRow[] | null; error: MiraMemoryDbError } | null = null;
  try {
    pull = await client
      .from(MIRA_MEMORY_TABLE)
      .select("id,text,source,created_at")
      .eq("user_id", userId);
  } catch (e) {
    pull = { data: null, error: e instanceof Error ? e : { message: String(e) } };
  }
  if (!stillCurrent()) return changed();
  const pullError = pull?.error;
  if (pullError) {
    if (isMissingRelationError(pullError)) {
      return localOnly("Cloud-Tabelle fehlt noch (Migration nicht angewendet).");
    }
    return {
      status: "error",
      notes: local,
      pushed: 0,
      pulled: 0,
      reason: errorText(pullError),
    };
  }

  const remote = (pull?.data ?? []).map(rowToNote);
  const { notes: merged, pulled } = mergeMiraMemoryNotes(local, remote);
  const remoteIds = new Set(remote.map((n) => n.id));
  const toPush = merged.filter((n) => !remoteIds.has(n.id));
  if (toPush.length > 0) {
    try {
      for (const note of toPush) {
        if (!stillCurrent()) return changed();
        const res = await saveNoteRemote(client, userId, note);
        if (!stillCurrent()) return changed();
        if (res.error || res.data !== true) {
          return {
            status: "error",
            notes: local,
            pushed: 0,
            pulled: 0,
            reason: res.error ? errorText(res.error) : "Notiz wurde im Konto nicht bestätigt.",
          };
        }
      }
    } catch (e) {
      if (!stillCurrent()) return changed();
      return {
        status: "error",
        notes: local,
        pushed: 0,
        pulled: 0,
        reason: errorText(e),
      };
    }
  }
  if (!stillCurrent()) return changed();
  try {
    save(merged, userId);
  } catch {
    return {
      status: "error",
      notes: local,
      pushed: 0,
      pulled: 0,
      reason: "Lokaler Abgleich konnte nicht gespeichert werden.",
    };
  }
  return { status: "synced", notes: merged, pushed: toPush.length, pulled, reason: "" };
}

/** Best-effort push after the user adds a note locally. Never throws. */
export async function pushMiraMemoryNote(
  note: MiraMemoryNote,
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
  expectedText: string | null = null,
): Promise<boolean> {
  const current = currentAccount(userId);
  if (!userId || !client || !note || !current()) return false;
  try {
    if (!isMiraMemoryEnabled(userId)) return false;
    const res = await saveNoteRemote(client, userId, note, expectedText);
    return current() && isMiraMemoryEnabled(userId) && !res.error && res.data === true;
  } catch {
    return false;
  }
}

/** Best-effort delete after the user removes a note locally. Never throws. */
export async function deleteMiraMemoryNoteRemote(
  id: string,
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
): Promise<boolean> {
  const current = currentAccount(userId);
  if (!userId || !client || !id || !current()) return false;
  try {
    const res = await client.from(MIRA_MEMORY_TABLE).delete().eq("user_id", userId).eq("id", id);
    return current() && !res.error;
  } catch {
    return false;
  }
}

/** Best-effort wipe after the user clears the memory locally. Never throws. */
export async function deleteAllMiraMemoryRemote(
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
): Promise<boolean> {
  const current = currentAccount(userId);
  if (!userId || !client || !current()) return false;
  try {
    const res = await client.from(MIRA_MEMORY_TABLE).delete().eq("user_id", userId);
    return current() && !res.error;
  } catch {
    return false;
  }
}
