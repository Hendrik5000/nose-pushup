import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
import { isKnownTool, recentTools, type AnyToolId } from "./tool-groups";

export const RECENT_TOOL_CHANGE = "alo-recent-tool-change";
export const recentToolHistoryKey = (owner: string) => scopedStorageKey("alo-recent-tools", owner);

const current = (owner: string, epoch: number) =>
  Boolean(owner) && getAloOwner() === owner && getAloOwnerEpoch() === epoch;

/** Only the existing local, account/backend-scoped list of four public tool IDs. */
export function readRecentToolHistory(owner: string, epoch: number): AnyToolId[] {
  if (!current(owner, epoch)) return [];
  try {
    return recentTools(window.localStorage.getItem(recentToolHistoryKey(owner)));
  } catch {
    return [];
  }
}

/** Record an actual opening at its host, not a search, suggestion or attempted launch. */
export function rememberRecentTool(owner: string, epoch: number, id: unknown) {
  if (!current(owner, epoch) || !isKnownTool(id)) return;
  try {
    const key = recentToolHistoryKey(owner);
    const raw = window.localStorage.getItem(key);
    const next = JSON.stringify(recentTools(raw, id));
    if (raw === next || !current(owner, epoch)) return;
    window.localStorage.setItem(key, next);
    window.dispatchEvent(new CustomEvent(RECENT_TOOL_CHANGE, { detail: { owner, epoch } }));
  } catch {
    // A tool stays usable without local storage.
  }
}
