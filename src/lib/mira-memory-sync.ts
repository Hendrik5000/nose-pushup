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

export type MiraMemorySupabase = {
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
    upsert: (rows: MiraMemoryRowInsert[]) => PromiseLike<{ error: MiraMemoryDbError }>;
    delete: () => {
      eq: (column: string, value: string) => PromiseLike<{ error: MiraMemoryDbError }>;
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

export async function syncMiraMemoryNotes(
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
  options: MiraMemorySyncOptions = {},
): Promise<MiraMemorySyncResult> {
  const load = options.loadNotes ?? loadMiraMemoryNotes;
  const save = options.saveNotes ?? saveMiraMemoryNotes;
  const isEnabled = options.isEnabled ?? isMiraMemoryEnabled;
  const local = load(userId);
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
  if (!isEnabled(userId)) return localOnly("Gedächtnis ist aus.");

  let pull: { data: MiraMemoryRow[] | null; error: MiraMemoryDbError } | null = null;
  try {
    pull = await client
      .from(MIRA_MEMORY_TABLE)
      .select("id,text,source,created_at")
      .eq("user_id", userId);
  } catch (e) {
    pull = { data: null, error: e instanceof Error ? e : { message: String(e) } };
  }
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
      const res = await client
        .from(MIRA_MEMORY_TABLE)
        .upsert(toPush.map((n) => noteToRow(n, userId)));
      if (res.error) {
        return {
          status: "error",
          notes: local,
          pushed: 0,
          pulled: 0,
          reason: errorText(res.error),
        };
      }
    } catch (e) {
      return {
        status: "error",
        notes: local,
        pushed: 0,
        pulled: 0,
        reason: errorText(e),
      };
    }
  }
  save(merged, userId);
  return { status: "synced", notes: merged, pushed: toPush.length, pulled, reason: "" };
}

/** Best-effort push after the user adds a note locally. Never throws. */
export async function pushMiraMemoryNote(
  note: MiraMemoryNote,
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
): Promise<boolean> {
  if (!userId || !client || !note) return false;
  try {
    const res = await client.from(MIRA_MEMORY_TABLE).upsert([noteToRow(note, userId)]);
    return !res.error;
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
  if (!userId || !client || !id) return false;
  try {
    // RLS scoping (auth.uid() = user_id) makes an extra user_id filter redundant.
    const res = await client.from(MIRA_MEMORY_TABLE).delete().eq("id", id);
    return !res.error;
  } catch {
    return false;
  }
}

/** Best-effort wipe after the user clears the memory locally. Never throws. */
export async function deleteAllMiraMemoryRemote(
  userId: string | null | undefined,
  client: MiraMemorySupabase | null,
): Promise<boolean> {
  if (!userId || !client) return false;
  try {
    const res = await client.from(MIRA_MEMORY_TABLE).delete().eq("user_id", userId);
    return !res.error;
  } catch {
    return false;
  }
}
