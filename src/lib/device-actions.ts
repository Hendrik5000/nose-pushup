import type { MiraDeviceCapability, MiraPermissionLevel } from "./mira-device-control";

/** What the device needs to allow before it runs an action; the gateway checks the same again. */
export const DEVICE_TOOLS = {
  "status.ping": ["status", "lesen"],
  "status.info": ["status", "lesen"],
  "programme.liste": ["programme", "lesen"],
  "programme.starten": ["programme", "steuern"],
  "programme.beenden": ["programme", "steuern"],
  "fenster.liste": ["fenster", "lesen"],
  "fenster.fokussieren": ["fenster", "steuern"],
  "fenster.minimieren": ["fenster", "steuern"],
  "fenster.maximieren": ["fenster", "steuern"],
  "eingabe.maus": ["eingaben", "steuern"],
  "eingabe.tastatur": ["eingaben", "steuern"],
  "dateien.auflisten": ["dateien", "lesen"],
  "dateien.lesen": ["dateien", "lesen"],
  "dateien.schreiben": ["dateien", "steuern"],
  "dateien.umbenennen": ["dateien", "steuern"],
  "dateien.verschieben": ["dateien", "steuern"],
  "einstellungen.oeffnen": ["einstellungen", "steuern"],
  "einstellungen.herunterfahren": ["einstellungen", "kritisch"],
  "einstellungen.abbrechen-herunterfahren": ["einstellungen", "steuern"],
  "audio.lautstaerke": ["audio", "steuern"],
  "audio.stummschalten": ["audio", "steuern"],
} as const satisfies Record<string, readonly [MiraDeviceCapability, MiraPermissionLevel]>;

export type DeviceTool = keyof typeof DEVICE_TOOLS;
export type DevicePermissions = Record<MiraDeviceCapability, MiraPermissionLevel>;

export const DEVICE_LEVELS: readonly { id: MiraPermissionLevel; name: string }[] = [
  { id: "keine", name: "Aus" },
  { id: "lesen", name: "Ansehen" },
  { id: "steuern", name: "Steuern" },
  { id: "kritisch", name: "Alles" },
];
const rank = (level: MiraPermissionLevel) => DEVICE_LEVELS.findIndex(({ id }) => id === level);
export const levelName = (level: MiraPermissionLevel) => DEVICE_LEVELS[rank(level)]?.name ?? level;

export const deviceAllows = (permissions: DevicePermissions, tool: DeviceTool) => {
  const [capability, level] = DEVICE_TOOLS[tool];
  return rank(permissions[capability]) >= rank(level);
};

/** The agent for Android only knows these two groups. */
export const ANDROID_CAPABILITIES: readonly MiraDeviceCapability[] = ["status", "audio"];

export const DEVICE_APPS = [
  ["explorer", "Explorer"],
  ["msedge", "Edge"],
  ["chrome", "Chrome"],
  ["firefox", "Firefox"],
  ["notepad", "Editor"],
  ["calc", "Rechner"],
  ["mspaint", "Paint"],
  ["code", "VS Code"],
  ["steam", "Steam"],
  ["discord", "Discord"],
] as const;

export const DEVICE_SETTINGS = [
  ["display", "Anzeige"],
  ["sound", "Ton"],
  ["network", "Netzwerk"],
  ["bluetooth", "Bluetooth"],
  ["windows-update", "Windows Update"],
  ["apps", "Apps"],
  ["personalization", "Aussehen"],
  ["privacy", "Datenschutz"],
] as const;

export const DEVICE_KEYS = [
  ["ENTER", "Eingabe"],
  ["ESC", "Escape"],
  ["TAB", "Tab"],
  ["BACKSPACE", "Rücktaste"],
  ["DELETE", "Entfernen"],
  ["UP", "Hoch"],
  ["DOWN", "Runter"],
  ["LEFT", "Links"],
  ["RIGHT", "Rechts"],
  ["HOME", "Anfang"],
  ["END", "Ende"],
  ["PAGEUP", "Bild hoch"],
  ["PAGEDOWN", "Bild runter"],
  ["CTRL+C", "Kopieren"],
  ["CTRL+V", "Einfügen"],
  ["CTRL+S", "Speichern"],
  ["CTRL+Z", "Rückgängig"],
  ["ALT+TAB", "Fenster wechseln"],
  ["F5", "Neu laden"],
] as const;

export const DEVICE_FOLDERS = [
  ["Desktop", "Desktop"],
  ["Documents", "Dokumente"],
  ["Downloads", "Downloads"],
] as const;
export type DeviceFolder = (typeof DEVICE_FOLDERS)[number][0];

export type DeviceAnswer = { ok: boolean; text: string; detail: string | null };

const REASONS: Record<string, string> = {
  "not-aus-aktiv": "Der Not-Aus ist aktiv. Setze ihn zuerst zurück.",
  "geraet-unbekannt": "Dieses Gerät ist nicht mehr gekoppelt.",
  "geraet-offline": "Das Gerät ist gerade offline.",
  "berechtigung-fehlt": "Dafür fehlt die Freigabe.",
  "bestaetigung-erforderlich": "Diese Aktion braucht deine Bestätigung.",
  "sitzung-laeuft-schon": "Es läuft schon eine Übertragung. Beende sie zuerst.",
  "keine-sitzung": "Es läuft gerade keine Übertragung.",
};
export const deviceReason = (reason: string | null | undefined) =>
  (reason && REASONS[reason]) || "Das Gerät hat die Aktion abgelehnt.";

/** Sent is not done: only the device itself can say that it worked. */
export function readDispatch(result: {
  dispatched: boolean | null;
  detail: string | null;
  reason: string | null;
  status?: string | null;
}): DeviceAnswer {
  const { detail } = result;
  if (result.dispatched === false)
    return { ok: false, text: deviceReason(result.reason), detail: null };
  if (result.status === "timeout")
    return {
      ok: false,
      text: "Das Gerät hat nicht geantwortet. Ob es geklappt hat, ist unbekannt.",
      detail: null,
    };
  if (result.status && result.status !== "ok")
    return { ok: false, text: detail ?? "Das hat auf dem Gerät nicht geklappt.", detail: null };
  return { ok: true, text: detail ?? "An das Gerät gesendet.", detail };
}

export type DeviceRow = Record<string, unknown>;

/** A device sends at most 500 characters, so a long list ends in the middle of an entry. */
export function readRows(detail: string | null): { rows: DeviceRow[]; cut: boolean } | null {
  const text = detail?.trim() ?? "";
  if (!text.startsWith("[")) return null;
  const read = (source: string) => {
    try {
      const value: unknown = JSON.parse(source);
      return Array.isArray(value)
        ? value.filter((row): row is DeviceRow => Boolean(row) && typeof row === "object")
        : null;
    } catch {
      return null;
    }
  };
  const whole = read(text);
  if (whole) return { rows: whole, cut: false };
  for (let end = text.lastIndexOf("}"); end > 0; end = text.lastIndexOf("}", end - 1)) {
    const rows = read(`${text.slice(0, end + 1)}]`);
    if (rows) return { rows, cut: true };
  }
  return { rows: [], cut: true };
}

const spell = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  if (hours >= 48) return `${Math.floor(hours / 24)} Tagen`;
  if (hours >= 1) return hours === 1 ? "einer Stunde" : `${hours} Stunden`;
  const minutes = Math.max(1, Math.floor(seconds / 60));
  return minutes === 1 ? "einer Minute" : `${minutes} Minuten`;
};

/** What the device says about itself, as pairs of a name and a value. */
export function readInfo(detail: string | null): [string, string][] {
  const text = detail?.trim() ?? "";
  if (text.startsWith("{")) {
    try {
      const info = JSON.parse(text) as DeviceRow;
      const pairs: [string, string][] = [];
      if (typeof info.machine === "string") pairs.push(["Name", info.machine]);
      if (typeof info.os === "string") pairs.push(["System", info.os.replace("Microsoft ", "")]);
      if (typeof info.uptimeSeconds === "number")
        pairs.push(["Eingeschaltet", `seit ${spell(info.uptimeSeconds)}`]);
      return pairs;
    } catch {
      return [];
    }
  }
  const [system, model, ...rest] = text.split(";").map((part) => part.trim());
  if (!system?.startsWith("Android") || !model) return [];
  const battery = rest.find((part) => part.startsWith("Akku "))?.slice(5);
  return [
    ["Modell", model],
    ["System", system],
    ...(battery ? [["Akku", battery.replace("%", " %")] as [string, string]] : []),
  ];
}

/** Folder and name inside one of the shared folders; the device refuses everything outside. */
export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);
export const parentPath = (path: string) => path.split("/").slice(0, -1).join("/");

/** Seconds a code is still good for. */
export const secondsLeft = (expiresAt: string, now: number) =>
  Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000)) || 0;
