import { shouldAutoRetryDynamicImport } from "./module-load-error";

const RETRY_KEY = "alo:dynamic-import-recovery-attempted";
const installed = new WeakSet<Window>();
let backgroundLoads = 0;

/**
 * Loads something nobody has asked for yet. If that fails, the open page must not be reloaded
 * for it, and the one automatic reload stays available for a page that really needs it.
 */
export async function loadInBackground<T>(load: () => Promise<T>): Promise<T> {
  backgroundLoads += 1;
  try {
    return await load();
  } finally {
    backgroundLoads -= 1;
  }
}

/**
 * Vite emits this event when a lazy route chunk or its stylesheet cannot be fetched. A single
 * online reload can recover clients holding an older document after a deploy.
 * Offline failures, a second failure, or a failure after interaction
 * stay on the explicit error-boundary UI. Never reset the latch on a load
 * timer: a lazy route can fail again after the timer and cause reload loops.
 */
export function installDynamicImportRecovery(): void {
  if (typeof window === "undefined" || installed.has(window)) return;
  installed.add(window);
  let interacted = false;
  const markInteraction = () => {
    interacted = true;
  };
  for (const event of ["pointerdown", "keydown", "beforeinput", "input"])
    window.addEventListener(event, markInteraction, { capture: true, once: true });

  const onPreloadError = (event: Event) => {
    // The failed lazy route may have been opened while editing another view.
    // Avoid reloading the document without a deliberate choice after interaction.
    if (interacted || backgroundLoads > 0) return;
    const error = (event as Event & { payload?: unknown }).payload;
    let alreadyRetried = false;

    try {
      alreadyRetried = window.sessionStorage.getItem(RETRY_KEY) === "1";
    } catch {
      return;
    }

    if (!shouldAutoRetryDynamicImport(error, window.navigator.onLine, alreadyRetried)) {
      return;
    }

    try {
      window.sessionStorage.setItem(RETRY_KEY, "1");
      // Do not reload if storage silently discarded the retry latch.
      if (window.sessionStorage.getItem(RETRY_KEY) !== "1") return;
    } catch {
      return;
    }

    // Keep the rejection intact until navigation starts. Cancelling Vite's event
    // can resolve a failed lazy import to undefined and mask the asset error.
    window.location.reload();
  };

  window.addEventListener("vite:preloadError", onPreloadError);
}
