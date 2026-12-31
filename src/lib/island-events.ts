export const CONTROL_CENTER = "alo-control-center";
/** Everything that goes on, the spaces and how Alo looks, above the current page. */
export const openControlCenter = () => window.dispatchEvent(new Event(CONTROL_CENTER));

/** Something the island shows was changed from outside of its own place. */
export const ISLAND_CHANGED = "alo-island-changed";
