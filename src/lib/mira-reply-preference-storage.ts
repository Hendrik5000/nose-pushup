import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { normalizeMiraReplyPreferences, type MiraReplyPreferences } from "./mira-reply-preferences";

const key = (userId: string) => scopedStorageKey("alo-mira-reply-preferences", userId);

export function readMiraReplyPreferences(userId: string): MiraReplyPreferences {
  if (!userId || getAloOwner() !== userId || typeof window === "undefined")
    return normalizeMiraReplyPreferences(null);
  try {
    return normalizeMiraReplyPreferences(
      JSON.parse(window.localStorage.getItem(key(userId)) ?? "null"),
    );
  } catch {
    return normalizeMiraReplyPreferences(null);
  }
}

export function saveMiraReplyPreferences(userId: string, epoch: number, value: unknown): boolean {
  if (
    !userId ||
    getAloOwner() !== userId ||
    getAloOwnerEpoch() !== epoch ||
    typeof window === "undefined"
  )
    return false;
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(normalizeMiraReplyPreferences(value)));
    return true;
  } catch {
    return false;
  }
}
