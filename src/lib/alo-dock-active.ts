type DockAppLink = { id: string; href: string };
type DockFolderLink = { id: string; apps: readonly string[] };

const parentApp = new Map([
  ["gta6", "games"],
  ["settings", "settings"],
  ["exercises", "training"],
  ["programs", "training"],
  ["calisthenics", "training"],
  ["coach", "training"],
  ["mira-devices", "mira"],
  ["mira-agent", "mira"],
  ["alo-code", "mira"],
  ["match", "sport"],
  ["football", "sport"],
]);

/** Returns one visible dock destination, without pretending an unpinned app is the current tab. */
export function activeAloDockPin(
  pathname: string,
  apps: readonly DockAppLink[],
  pins: readonly string[],
  folders: readonly DockFolderLink[],
): string | null {
  const cleanPath = pathname.replace(/\/+$/, "");
  if (!cleanPath.startsWith("/") || cleanPath === "/areas") return null;

  const app = apps
    .filter(
      ({ href }) =>
        /^\/[a-z][a-z0-9/-]*$/i.test(href) &&
        (cleanPath === href || cleanPath.startsWith(`${href}/`)),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];

  const findPin = (appId: string | undefined) => {
    if (!appId) return null;
    if (pins.includes(appId)) return appId;
    return (
      pins.find((pin) =>
        folders.some((folder) => folder.id === pin && folder.apps.includes(appId)),
      ) ?? null
    );
  };

  return findPin(app?.id) ?? findPin(parentApp.get(cleanPath.split("/")[1]));
}
