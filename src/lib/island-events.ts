export const CONTROL_CENTER = "alo-control-center";
/** Everything that goes on, the spaces and how Alo looks, above the current page. */
export const openControlCenter = () => window.dispatchEvent(new Event(CONTROL_CENTER));
