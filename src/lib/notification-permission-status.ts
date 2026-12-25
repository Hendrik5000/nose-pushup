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
