export type DeviceNotificationPermission = NotificationPermission | "unsupported" | "checking";

export function notificationPermissionStatus(permission: DeviceNotificationPermission) {
  switch (permission) {
    case "granted":
      return {
        label: "Erlaubt",
        hint: "Was du bekommst, wählst du hier unten.",
      };
    case "denied":
      return {
        label: "Blockiert",
        hint: "Erlaube Benachrichtigungen in den Website-Einstellungen deines Browsers.",
      };
    case "default":
      return {
        label: "Noch nicht erlaubt",
        hint: "Schalte unten etwas ein, dann fragt dein Browser nach.",
      };
    case "unsupported":
      return {
        label: "Hier nicht möglich",
        hint: "Dieser Browser kann keine Benachrichtigungen zeigen.",
      };
    case "checking":
      return { label: "Wird geprüft …", hint: "Alo fragt deinen Browser." };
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
      return "Eingeschaltet, aber dein Browser blockiert sie.";
    case "default":
      return "Eingeschaltet, aber die Erlaubnis im Browser fehlt.";
    case "unsupported":
      return "Eingeschaltet, in diesem Browser aber nicht verfügbar.";
    case "checking":
      return "Eingeschaltet, die Erlaubnis wird geprüft.";
    case "granted":
      return channel === "local"
        ? "Kommt nur, solange Alo läuft."
        : "Ob jede ankommt, kann Alo nicht prüfen.";
  }
}
