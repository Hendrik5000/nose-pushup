import type { AnyRouter } from "@tanstack/react-router";
import {
  emptyUsageStore,
  normalizeUsageStore,
  topApps,
  trackedAppForPath,
  type TrackedApp,
  type UsageStore,
} from "./alo-preferences";
import { readLocal } from "./local-store";

/** Where each counted app opens. Mira is the start page and there anyway. */
const APP_PAGES: Partial<Record<TrackedApp, string>> = {
  health: "/health",
  workout: "/training",
  coach: "/coach",
  nexus: "/chat",
  mira: "/ai",
  marketplace: "/marketplace",
  games: "/games",
  browser: "/browser",
  sports: "/sports",
  football: "/football",
  settings: "/profile",
  postfach: "/postfach",
  exercises: "/exercises",
  programs: "/programs",
  clubs: "/clubs",
};

const PAGE_LIMIT = 3;
/** One look at an app is no habit. */
const MIN_OPENS = 3;

/** The pages this account opens most on this device, without the one that is open. */
export function frequentPages(usage: UsageStore, pathname: string): string[] {
  const open = trackedAppForPath(pathname);
  return topApps(usage, PAGE_LIMIT + 1)
    .filter(({ key, opens }) => key !== open && opens >= MIN_OPENS)
    .flatMap(({ key }) => APP_PAGES[key] ?? [])
    .slice(0, PAGE_LIMIT);
}

function connectionIsSlow(): boolean {
  const { connection } = navigator as Navigator & { connection?: { effectiveType?: string } };
  return /2g|3g/.test(connection?.effectiveType ?? "");
}

/**
 * Those pages as parts for `useWarmParts`. Only their program files are fetched, the same for
 * everyone: `loadRouteChunk` runs no page, no access check and no reading of data.
 */
export function frequentPageParts(router: AnyRouter, pathname: string) {
  if (connectionIsSlow()) return [];
  const usage = normalizeUsageStore(readLocal("usage", emptyUsageStore()));
  return frequentPages(usage, pathname).map((page) => ({
    preload: async () => {
      const [routes] = router.getMatchedRoutes(page);
      await Promise.all(routes.map((route) => router.loadRouteChunk(route)));
    },
  }));
}
