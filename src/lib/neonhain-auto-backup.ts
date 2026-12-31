import { NEONHAIN_SAVE_MAX, normalizeNeonhainSave } from "./neonhain-local-saves";

type BackupStorage = Pick<Storage, "getItem">;
export type NeonhainAutoBackup = {
  filename: string;
  body: string;
  type: "application/json" | "text/plain";
  valid: boolean;
};

/**
 * Copy the active account's existing automatic save without modifying it.
 * A validated copy uses the same import format as a manual slot. An older,
 * unreadable (but bounded) record can still be exported verbatim for recovery.
 */
export function readNeonhainAutoBackup(
  storage: BackupStorage | null,
  userId: string,
): NeonhainAutoBackup | null {
  if (!storage || !/^[-\w]{1,128}$/.test(userId)) return null;
  try {
    const raw = storage.getItem("alo:neonhain:auto:v1:" + userId);
    if (!raw || raw.length > NEONHAIN_SAVE_MAX) return null;
    try {
      const game = normalizeNeonhainSave(JSON.parse(raw)?.game);
      if (game) {
        return {
          filename: "neonhain-autosave.json",
          body: JSON.stringify(game),
          type: "application/json",
          valid: true,
        };
      }
    } catch {
      // Preserve the exact old bytes instead of guessing at or rewriting them.
    }
    return {
      filename: "neonhain-autosave-rohbackup.txt",
      body: raw,
      type: "text/plain",
      valid: false,
    };
  } catch {
    return null;
  }
}
