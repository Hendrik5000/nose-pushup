import { HOME_OTHER_AREAS } from "./home-app-menus";
import type { MarketplacePluginManifest } from "./marketplace";

const PLATFORM_APP_ROUTES = new Set<string>([
  "/ai",
  "/chat",
  "/training",
  "/exercises",
  "/gta6",
  "/sports",
  "/marketplace",
  "/games",
  "/tools",
  "/postfach",
  "/news",
  "/profile",
  "/areas",
  "/admin",
  "/coach",
  "/football",
  ...HOME_OTHER_AREAS.map(({ to }) => to),
]);

/** An existing Alo area does not need to be installed as a marketplace shortcut. */
export function isBuiltInMarketplaceApp(plugin: MarketplacePluginManifest): boolean {
  return plugin.action.type === "navigate" && PLATFORM_APP_ROUTES.has(plugin.action.to);
}

export function marketplaceDisplayApps(
  plugins: readonly MarketplacePluginManifest[],
  installed: ReadonlySet<string>,
  showInstalled: boolean,
): MarketplacePluginManifest[] {
  return plugins.filter(
    (plugin) => showInstalled || (!installed.has(plugin.id) && !isBuiltInMarketplaceApp(plugin)),
  );
}

/** Separate management view: never mix already installed items into discovery. */
export function marketplaceInstalledApps(
  plugins: readonly MarketplacePluginManifest[],
  installed: ReadonlySet<string>,
): MarketplacePluginManifest[] {
  return plugins.filter((plugin) => {
    // Preserve previously installed Football links, but never offer a second built-in Sports app.
    if (plugin.id === "alo-football") return installed.has(plugin.id);
    return installed.has(plugin.id) || isBuiltInMarketplaceApp(plugin);
  });
}
