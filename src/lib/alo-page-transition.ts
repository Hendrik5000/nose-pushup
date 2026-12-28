import { prefersReducedMotion } from "./alo-motion";

type Location = { pathname: string; state?: { __TSR_index?: number } };
type PageTransitionRouter = {
  state: { resolvedLocation?: Location };
  latestLocation: Location;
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

type Launch = { from: string; to: string; x: number; y: number };
let pending: Launch | undefined;

/** Read the icon before routing, while the library or folder is still visible. */
export function rememberLaunch(link: HTMLAnchorElement) {
  pending = undefined;
  if (prefersReducedMotion() || !link.closest(".alo-shell-tile,.alo-shell-dock,[data-home-app-id]"))
    return;
  const icon = link.querySelector("img,svg");
  const bounds = icon?.getBoundingClientRect();
  const rect = bounds?.width && bounds.height ? bounds : link.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const point = {
    from: location.pathname,
    to: new URL(link.href).pathname,
    x: (rect.left + rect.width / 2) / window.innerWidth,
    y: (rect.top + rect.height / 2) / window.innerHeight,
  };
  pending = point;
  return () => {
    if (pending === point) pending = undefined;
  };
}

export function navigationDirection(from: Location, to: Location) {
  const before = from.state?.__TSR_index,
    after = to.state?.__TSR_index;
  if (before === undefined || after === undefined || before === after) return null;
  return after < before ? "alo-back" : "alo-forward";
}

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

  // Only keep coordinates for this router, never conversation content or URL parameters.
  const origins = new Map<number, Launch>();
  router.startViewTransition = (update) => {
    const launch = pending;
    pending = undefined;
    const from = router.state.resolvedLocation?.pathname;
    if (
      from === undefined ||
      from === router.latestLocation.pathname ||
      page.visibilityState === "hidden" ||
      prefersReducedMotion()
    )
      return update();
    const previous = router.state.resolvedLocation!;
    const next = router.latestLocation;
    const types = [ALO_PAGE_TRANSITION];
    const direction = navigationDirection(previous, next);
    const root = document.documentElement;
    if (root.dataset.moduleSwipe) return update();
    if (root.dataset.aloMotion !== "subtle") {
      const index = previous.state?.__TSR_index;
      const destination = next.state?.__TSR_index;
      const saved = index === undefined ? undefined : origins.get(index);
      let point: Launch | undefined;
      if (
        direction === "alo-back" &&
        saved?.to === from &&
        saved.from === next.pathname &&
        destination === index! - 1
      ) {
        point = saved;
        types.push("alo-close");
      } else if (launch?.from === from && launch.to === next.pathname) {
        point = launch;
        types.push("alo-launch");
        if (destination !== undefined) {
          origins.set(destination, launch);
          if (origins.size > 24) origins.delete(origins.keys().next().value!);
        }
      } else if (direction) types.push(direction);
      if (point)
        root.style.setProperty("--alo-launch-origin", point.x * 100 + "% " + point.y * 100 + "%");
    }
    const transition = page.startViewTransition!({ update, types });
    const skipped = () => {};
    transition.ready.catch(skipped);
    transition.finished.catch(skipped);
    return transition.updateCallbackDone;
  };
}

function supportsTransitionTypes(): boolean {
  return Boolean(globalThis.CSS?.supports?.("selector(:active-view-transition-type(a))"));
}
