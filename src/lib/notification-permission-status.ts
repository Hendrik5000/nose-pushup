export type DeviceNotificationPermission = NotificationPermission | "unsupported" | "checking";

export function notificationPermissionStatus(permission: DeviceNotificationPermission) {
  switch (permission) {
    case "granted":
      return {
        label: "Erlaubt",
        hint: "Dein Browser darf Benachrichtigungen anzeigen. Alo-Einstellungen gelten separat.",
      };
    case "denied":
      return {
        label: "Blockiert",
        hint: "Erlaube Benachrichtigungen in den Website-Einstellungen deines Browsers.",
      };
    case "default":
      return {
        label: "Noch nicht erlaubt",
        hint: "Beim Aktivieren einer Erinnerung oder von Cloud Push fragt dein Browser nach.",
      };
    case "unsupported":
      return {
        label: "Nicht unterstützt",
        hint: "Dieser Browser unterstützt keine Benachrichtigungen.",
      };
    case "checking":
      return { label: "Wird geprüft …", hint: "Berechtigung wird auf diesem Gerät ermittelt." };
  }
}

/** A saved preference or registered endpoint is not a delivery receipt. */
export function activeNotificationHint(
  permission: DeviceNotificationPermission,
  active: boolean,
  channel: "local" | "push",
): string | null {
  if (!active) return null;
  switch (permission) {
    case "denied":
      return "Aktiviert, aber Browser-Berechtigung blockiert.";
    case "default":
      return "Aktiviert, aber Browser-Berechtigung fehlt.";
    case "unsupported":
      return "Aktiviert, auf diesem Browser nicht verfügbar.";
    case "checking":
      return "Aktiviert, Browser-Berechtigung wird geprüft.";
    case "granted":
      return channel === "local"
        ? "Aktiviert · Erinnerungen nur, solange Alo läuft."
        : "Registriert · Zustellung nicht bestätigt.";
  }
}
