import {
  Activity,
  AppWindow,
  Folder,
  Keyboard,
  Layers,
  Monitor,
  Settings2,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { ANDROID_CAPABILITIES, DEVICE_LEVELS } from "@/lib/device-actions";
import type { MiraDeviceCapability, MiraPermissionLevel } from "@/lib/mira-device-control";
import type { MiraGatewayDevice } from "@/lib/mira-device-control.server";

const GROUPS: readonly [MiraDeviceCapability, LucideIcon, string, string][] = [
  ["status", Activity, "Status", "Ob das Gerät an ist und wie es ihm geht"],
  ["audio", Volume2, "Audio", "Lautstärke und stumm"],
  ["programme", AppWindow, "Programme", "Programme sehen, öffnen und schließen"],
  ["fenster", Layers, "Fenster", "Fenster sehen und nach vorn holen"],
  ["bildschirm", Monitor, "Bildschirm", "Den Bildschirm hier ansehen, ab „Steuern“"],
  ["eingaben", Keyboard, "Eingaben", "Tippen und klicken, ab „Steuern“"],
  ["dateien", Folder, "Dateien", "Desktop, Dokumente und Downloads"],
  [
    "einstellungen",
    Settings2,
    "Einstellungen",
    "Windows-Einstellungen, mit „Alles“ auch ausschalten",
  ],
];

/** What Mira may do on this device. Every group is set on its own; nothing is switched on together. */
export function DevicePermissions({
  device,
  busy,
  onChange,
}: {
  device: MiraGatewayDevice;
  busy: boolean;
  onChange: (capability: MiraDeviceCapability, level: MiraPermissionLevel) => void;
}) {
  // What Android cannot do is only listed while it is still allowed, so it can be switched off.
  const groups = GROUPS.filter(
    ([id]) =>
      device.platform !== "android" ||
      ANDROID_CAPABILITIES.includes(id) ||
      device.permissions[id] !== "keine",
  );
  return (
    <section className="device-card" aria-labelledby="device-rights">
      <h3 id="device-rights" tabIndex={-1}>
        Freigaben
      </h3>
      <p className="device-note">
        {device.online
          ? "Mira darf auf diesem Gerät nur, was du hier erlaubst."
          : "Ändern kannst du sie, sobald das Gerät verbunden ist."}
      </p>
      <ul className="device-rights">
        {groups.map(([id, Icon, name, hint]) => {
          const at = DEVICE_LEVELS.findIndex((level) => level.id === device.permissions[id]);
          return (
            <li key={id} data-on={at > 0 || undefined}>
              <span className="device-part-icon" aria-hidden="true">
                <Icon />
              </span>
              <span>
                <strong>{name}</strong>
                <small>{hint}</small>
              </span>
              {device.online ? (
                <span className="device-levels" role="group" aria-label={`Freigabe für ${name}`}>
                  {DEVICE_LEVELS.map((level, index) => (
                    <button
                      key={level.id}
                      type="button"
                      disabled={busy}
                      aria-pressed={index === at}
                      onClick={() => index !== at && onChange(id, level.id)}
                    >
                      {level.name}
                    </button>
                  ))}
                </span>
              ) : (
                <b>{DEVICE_LEVELS[at]?.name}</b>
              )}
            </li>
          );
        })}
      </ul>
      <p className="device-note">
        Schließen, Ändern und Herunterfahren fragt auch mit „Alles“ jedes Mal nach. Befehlszeilen
        bleiben immer gesperrt.
      </p>
    </section>
  );
}
