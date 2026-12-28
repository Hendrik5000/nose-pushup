import { prefersReducedMotion } from "./alo-motion";

type PageTransitionRouter = {
  state: { resolvedLocation?: { pathname: string } };
  latestLocation: { pathname: string };
  startViewTransition: (update: () => Promise<void>) => Promise<void>;
};

type ViewTransitionDocument = {
  visibilityState: string;
  startViewTransition?: (options: { update: () => Promise<void>; types: string[] }) => {
    updateCallbackDone: Promise<void>;
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

/** Name of the transition type `alo-motion.css` styles. */
export const ALO_PAGE_TRANSITION = "alo-page";

/**
 * Lets the browser blend one Alo page into the next while the dock stays in place.
 *
 * Only a real page change moves: opening a game, a tab or a panel changes the search or
 * hash and brings its own motion. Browsers without view transition types, hidden tabs and
 * people who asked for less motion simply get the next page at once.
 *
 * The router's own `defaultViewTransition` is not used because it leaves the promises of a
 * skipped transition unhandled, which would show up as an app error.
 */
export function installPageTransitions(router: PageTransitionRouter): void {
  if (typeof document === "undefined") return;
  const page = document as unknown as ViewTransitionDocument;
  if (!page.startViewTransition || !supportsTransitionTypes()) return;

  router.startViewTransition = (update) => {
    const from = router.state.resolvedLocation?.pathname;
    if (
      from === undefined ||
      from === router.latestLocation.pathname ||
      page.visibilityState === "hidden" ||
      prefersReducedMotion()
    )
      return update();
    const transition = page.startViewTransition!({ update, types: [ALO_PAGE_TRANSITION] });
    const skipped = () => {};
    transition.ready.catch(skipped);
    transition.finished.catch(skipped);
    return transition.updateCallbackDone;
  };
}

function supportsTransitionTypes(): boolean {
  return Boolean(globalThis.CSS?.supports?.("selector(:active-view-transition-type(a))"));
}
