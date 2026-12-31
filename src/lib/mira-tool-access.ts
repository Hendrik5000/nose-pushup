import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { openAloTool } from "./alo-tools";
import { ALO_TOOL_CATALOG } from "./alo-tool-catalog";
import type { Tool } from "./studio";

/** Only known, current-account tool destinations are accepted; no data is read or written. */
export function openMiraCatalogueTool(
  id: unknown,
  owner: string,
  epoch: number,
  openStudio: (id: Tool) => void,
  start?: string,
): boolean {
  if (!owner || getAloOwner() !== owner || getAloOwnerEpoch() !== epoch) return false;
  const entry = ALO_TOOL_CATALOG.find((one) => one.id === id);
  if (!entry || (start !== undefined && entry.kind !== "small")) return false;
  if (entry.kind === "small") openAloTool(entry.id, start);
  else if (entry.kind === "workspace")
    window.dispatchEvent(
      new CustomEvent("alo-open-workspace", {
        cancelable: true,
        detail: { userId: owner, tab: entry.id },
      }),
    );
  else openStudio(entry.id);
  return true;
}
