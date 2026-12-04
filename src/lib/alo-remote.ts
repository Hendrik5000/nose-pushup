// Alo-Fernbedienung Phase 1 (Alo 1.260): geräteübergreifende Deep-Link-Befehle.
//
// Ehrlicher Rahmen: Ein Browser darf keine Eingaben auf anderen Geräten
// injizieren — eine echte OS-Bildschirm-Fernsteuerung ist web-technisch nicht
// möglich. Phase 1 steuert stattdessen Alo selbst: Ein Gerät sendet einen
// Befehl ("Öffne Bereich X"), das Zielgerät führt ihn aus, sobald Alo dort im
// Vordergrund läuft (empfangen über die Tabelle `device_commands`, siehe
// docs/alo-fernbedienung.md). Die SQL-Definition für die vom Besitzer manuell
// anzulegende Tabelle liegt in docs/alo-fernbedienung.md.

export const REMOTE_DEVICE_ID_KEY = "alo-remote-device-id";
export const REMOTE_DEVICE_LABEL_KEY = "alo-remote-device-label";

export const REMOTE_COMMAND_OPEN = "open";
export const REMOTE_COMMAND_HELLO = "device-hello";
export const REMOTE_COMMAND_POLL_MS = 45_000;

/** Kuratierte, echt existierende Alo-Bereiche als Fernbedienungs-Ziele. */
export const ALO_REMOTE_ROUTES = [
  { route: "/training", label: "Training" },
  { route: "/health", label: "Health" },
  { route: "/run", label: "Lauf" },
  { route: "/coach", label: "Coach" },
  { route: "/programs", label: "Programme" },
  { route: "/exercises", label: "Übungen" },
  { route: "/calisthenics", label: "Calisthenics" },
  { route: "/clubs", label: "Vereine" },
  { route: "/leaderboard", label: "Rangliste" },
  { route: "/season", label: "Saison" },
  { route: "/battle", label: "Battle" },
  { route: "/battle-league", label: "Battle-Liga" },
  { route: "/tools", label: "Werkzeuge" },
  { route: "/areas", label: "Bereiche" },
  { route: "/games", label: "Spiele" },
  { route: "/chat", label: "Nexus" },
  { route: "/ai", label: "Mira" },
  { route: "/postfach", label: "Postfach" },
  { route: "/alarm", label: "Alarm" },
  { route: "/profile", label: "Profil" },
] as const;

export type AloRemoteRoute = (typeof ALO_REMOTE_ROUTES)[number]["route"];

export function isAloRemoteRoute(value: unknown): value is AloRemoteRoute {
  return typeof value === "string" && ALO_REMOTE_ROUTES.some((entry) => entry.route === value);
}

export function aloRemoteRouteLabel(route: string): string {
  return ALO_REMOTE_ROUTES.find((entry) => entry.route === route)?.label ?? route;
}

/** Stabile Geräte-ID pro Browser (localStorage, einmalig erzeugt). */
export function getRemoteDeviceId(): string {
  if (typeof window === "undefined") return "";
  let id = window.localStorage.getItem(REMOTE_DEVICE_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(REMOTE_DEVICE_ID_KEY, id);
  }
  return id;
}

/** Ehrliche Geräte-Erkennung aus dem echten User-Agent (kein geratenes Label). */
export function detectRemoteDeviceLabel(
  userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent,
): string {
  if (/iPhone/i.test(userAgent)) return "iPhone";
  if (/iPad/i.test(userAgent)) return "iPad";
  if (/Android/i.test(userAgent)) {
    return /Mobile/i.test(userAgent) ? "Android-Handy" : "Android-Tablet";
  }
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "Mac";
  if (/Windows/i.test(userAgent)) return "Windows-PC";
  if (/CrOS/i.test(userAgent)) return "Chromebook";
  if (/Linux/i.test(userAgent)) return "Linux-Gerät";
  return "Dieses Gerät";
}

const REMOTE_LABEL_MAX = 40;

export function getRemoteDeviceLabel(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(REMOTE_DEVICE_LABEL_KEY) ?? "";
}

export function setRemoteDeviceLabel(label: string): string {
  if (typeof window === "undefined") return "";
  const clean = label.trim().slice(0, REMOTE_LABEL_MAX);
  if (clean) {
    window.localStorage.setItem(REMOTE_DEVICE_LABEL_KEY, clean);
  } else {
    window.localStorage.removeItem(REMOTE_DEVICE_LABEL_KEY);
  }
  return clean;
}

/** Angezeigter Name: eigener Label (falls gesetzt), sonst ehrliche Erkennung. */
export function remoteDeviceDisplayName(): string {
  return getRemoteDeviceLabel() || detectRemoteDeviceLabel();
}

/** Kurze, lesbare Geräte-Kennung für Listen (erste ID-Gruppe). */
export function shortRemoteDeviceId(deviceId: string): string {
  const first = deviceId.split("-")[0] ?? "";
  return first ? first.slice(0, 8) : deviceId.slice(0, 8);
}

export type RemoteDeviceSummary = {
  deviceId: string;
  label: string;
  lastSeen: string | null;
};

export type RemoteCommandRow = {
  command: string;
  payload: { route?: string } | null;
};

/** Führt einen empfangenen "open"-Befehl aus (echte Navigation, kein Fake). */
export function applyRemoteOpenCommand(route: string): boolean {
  if (!isAloRemoteRoute(route) || typeof window === "undefined") return false;
  window.location.assign(route);
  return true;
}
