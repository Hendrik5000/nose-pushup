import manifestBase from "./alo-web-manifest.json";

export const ALO_LAUNCHER_SHORTCUT_COOKIE = "alo_launcher_shortcuts_v1";
export const ALO_LAUNCHER_SHORTCUT_LIMIT = 4;
export const ALO_LAUNCHER_SHORTCUTS = manifestBase.shortcuts.map((shortcut) => ({
  ...shortcut,
  id: shortcut.icons[0].src
    .split("/")
    .pop()!
    .replace(/\.png$/, ""),
}));
const allowed = new Set(ALO_LAUNCHER_SHORTCUTS.map(({ id }) => id));
export const DEFAULT_ALO_LAUNCHER_SHORTCUTS = ["training", "mira", "nexus", "sports"];

export function safeLauncherShortcutIds(value: string | null): string[] {
  if (value === "none") return [];
  if (!value || value.length > 200) return [...DEFAULT_ALO_LAUNCHER_SHORTCUTS];
  const ids = [
    ...new Set(
      value
        .split(",")
        .map((id) => (id === "football" ? "sports" : id))
        .filter((id) => allowed.has(id)),
    ),
  ];
  return ids.length
    ? ids.slice(0, ALO_LAUNCHER_SHORTCUT_LIMIT)
    : [...DEFAULT_ALO_LAUNCHER_SHORTCUTS];
}

export function readLauncherShortcutIds(cookie: string): string[] {
  const part = cookie
    .split(";")
    .map((candidate) => candidate.trim())
    .find((candidate) => candidate.startsWith(ALO_LAUNCHER_SHORTCUT_COOKIE + "="));
  return safeLauncherShortcutIds(part?.slice(ALO_LAUNCHER_SHORTCUT_COOKIE.length + 1) ?? null);
}

export function launcherShortcutCookie(ids: readonly string[], secure: boolean): string {
  const value = ids.length ? safeLauncherShortcutIds(ids.join(",")).join(",") : "none";
  return `${ALO_LAUNCHER_SHORTCUT_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function aloManifestForCookie(cookie: string) {
  return {
    ...manifestBase,
    shortcuts: readLauncherShortcutIds(cookie).flatMap((id) => {
      const match = ALO_LAUNCHER_SHORTCUTS.find((shortcut) => shortcut.id === id);
      if (!match) return [];
      const { id: _internal, ...shortcut } = match;
      return [shortcut];
    }),
  };
}

export function renderAloManifest(request: Request): Response {
  return new Response(
    request.method === "HEAD"
      ? null
      : JSON.stringify(aloManifestForCookie(request.headers.get("cookie") ?? "")),
    {
      headers: {
        "content-type": "application/manifest+json; charset=utf-8",
        "cache-control": "private, no-store",
        vary: "Cookie",
      },
    },
  );
}
