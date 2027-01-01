import { getAloStartRedirect } from "./alo-start-page";

/** Areas that keep the Alo dock and show their own tabs directly above it. */
const TABBED_AREAS = new Set([
  "/training",
  "/exercises",
  "/programs",
  "/coach",
  "/calisthenics",
  "/health",
  "/tools",
  "/postfach",
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/season",
  "/clubs",
  "/mira-devices",
]);

function cleanPath(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

export function hasAloAreaTabs(pathname: string): boolean {
  return TABBED_AREAS.has(cleanPath(pathname));
}

/**
 * Running activities (an open game, a workout, a live duel) deliberately stay without a
 * dock, so a stray tap cannot end them. The page for runs has the dock and hides it itself
 * while a run is being recorded. Unknown routes are left alone too.
 */
export function hasAloAreaDock(pathname: string, gameOpen = false): boolean {
  if (gameOpen) return false;
  const path = cleanPath(pathname);
  return (
    hasAloAreaTabs(path) ||
    path === "/games" ||
    path === "/run" ||
    path === "/news" ||
    path === "/profile" ||
    path.startsWith("/settings/")
  );
}

/** Single pages with the dock that are not one of the areas above. */
const DOCK_PAGES = new Set([
  "/ai",
  "/mira-agent",
  "/alo-code",
  "/areas",
  "/chat",
  "/gta6",
  "/clubs",
  "/alarm",
  "/dashboard",
  "/shared",
]);

/** Whether a page of the signed-in area shows the Alo dock at the lower edge. */
export function hasAloDock(pathname: string, gameOpen = false): boolean {
  return DOCK_PAGES.has(pathname) || hasAloAreaDock(pathname, gameOpen);
}

/** The first picture shows the dock of the target of an ordinary root visit. */
export function hasAloStartDock(pathname: string, gameOpen = false): boolean {
  return hasAloDock(getAloStartRedirect(pathname) ?? pathname, gameOpen);
}
