import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import {
  readAccountPreference,
  saveAccountPreference,
  subscribeAccountPreference,
} from "./account-preferences-sync";
import { normalizeMiraReplyPreferences, type MiraReplyPreferences } from "./mira-reply-preferences";

const key = (userId: string) => scopedStorageKey("alo-mira-reply-preferences", userId);
const REPLY_PREFERENCES_EVENT = "alo-mira-reply-preferences-changed";

export function subscribeMiraReplyPreferences(userId: string, callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const local = (event: Event) => {
    if ((event as CustomEvent<string>).detail === key(userId)) callback();
  };
  const remote = (event: StorageEvent) => {
    if (event.key === key(userId) || event.key === null) callback();
  };
  window.addEventListener(REPLY_PREFERENCES_EVENT, local);
  window.addEventListener("storage", remote);
  const stop = subscribeAccountPreference(userId, "mira-reply", callback);
  return () => {
    stop();
    window.removeEventListener(REPLY_PREFERENCES_EVENT, local);
    window.removeEventListener("storage", remote);
  };
}

export function readMiraReplyPreferences(userId: string): MiraReplyPreferences {
  if (!userId || getAloOwner() !== userId || typeof window === "undefined")
    return normalizeMiraReplyPreferences(null);
  try {
    return normalizeMiraReplyPreferences(readAccountPreference(userId, "mira-reply"));
  } catch {
    return normalizeMiraReplyPreferences(null);
  }
}

export function saveMiraReplyPreferences(
  userId: string,
  epoch: number,
  value: unknown,
  expected?: MiraReplyPreferences,
): boolean {
  if (
    !userId ||
    getAloOwner() !== userId ||
    getAloOwnerEpoch() !== epoch ||
    typeof window === "undefined"
  )
    return false;
  try {
    if (expected) {
      const actual = normalizeMiraReplyPreferences(readAccountPreference(userId, "mira-reply"));
      if (JSON.stringify(actual) !== JSON.stringify(normalizeMiraReplyPreferences(expected)))
        return false;
    }
    window.localStorage.setItem(key(userId), JSON.stringify(normalizeMiraReplyPreferences(value)));
    saveAccountPreference(userId, "mira-reply", normalizeMiraReplyPreferences(value));
  } catch {
    return false;
  }
  // The write is already complete; optional local notification cannot make it a failed save.
  try {
    window.dispatchEvent(new CustomEvent(REPLY_PREFERENCES_EVENT, { detail: key(userId) }));
  } catch {
    /* optional UI notification */
  }
  return true;
}

export type MiraReplyPreferenceField = keyof MiraReplyPreferences;
export function resetMiraReplyPreference(
  userId: string,
  epoch: number,
  field: MiraReplyPreferenceField,
  expected: MiraReplyPreferences,
): boolean {
  if (field !== "length" && field !== "language" && field !== "address" && field !== "tone")
    return false;
  const defaults = normalizeMiraReplyPreferences(null);
  return saveMiraReplyPreferences(
    userId,
    epoch,
    { ...expected, [field]: defaults[field] },
    expected,
  );
}
