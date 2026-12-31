import { readLocal, writeLocal } from "./local-store";

export const CONTROL_CENTER = "alo-control-center";
/** Everything that goes on, the spaces and how Alo looks, above the current page. */
export const openControlCenter = () => window.dispatchEvent(new Event(CONTROL_CENTER));

/** Something the island shows was changed from outside of its own place. */
export const ISLAND_CHANGED = "alo-island-changed";

/** Whether the island also stays while nothing goes on. Off until somebody wants it. */
export const isIslandAlways = () => readLocal<unknown>("island-always", false) === true;
export function setIslandAlways(on: boolean) {
  writeLocal("island-always", on);
  window.dispatchEvent(new Event(ISLAND_CHANGED));
}
