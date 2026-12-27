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
 * Running activities (an open game, a workout, a live duel, a run) deliberately stay
 * without a dock, so a stray tap cannot end them. Unknown routes are left alone too.
 */
export function hasAloAreaDock(pathname: string, gameOpen = false): boolean {
  if (gameOpen) return false;
  const path = cleanPath(pathname);
  return (
    hasAloAreaTabs(path) ||
    path === "/games" ||
    path === "/profile" ||
    path.startsWith("/settings/")
  );
}
