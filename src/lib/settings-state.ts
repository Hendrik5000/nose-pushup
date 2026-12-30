import type { ProfileSettingsCategoryId } from "./profile-settings";
import type { DeviceNotificationPermission } from "./notification-permission-status";

/** How far the chosen colour is turned for a part of the settings, in degrees. */
export const SETTINGS_TURNS: Record<ProfileSettingsCategoryId, number> = {
  profile: 0,
  apps: 70,
  appearance: 115,
  training: -160,
  community: 140,
  notifications: -125,
  controls: 40,
  privacy: -105,
  history: 60,
  security: -40,
  support: 20,
  "alo-lokal": 95,
};

export type SettingsFacts = {
  /** Null until the profile is there: nothing is claimed about it before. */
  profile: {
    name: string | null;
    sound: boolean;
    haptics: boolean;
    share: boolean;
    streak: number;
  } | null;
  guest: boolean;
  permission: DeviceNotificationPermission;
  /** What only this device knows; null until it has been read. */
  device: DeviceLook | null;
};

/** The names of what is chosen on this device. */
export type DeviceLook = {
  theme: string;
  accent: string;
  style: string;
  /** Null while the bar is put away. */
  navigation: string | null;
  text: string;
  motion: string;
};

const onOff = (on: boolean) => (on ? "an" : "aus");

/** What is set right now, in one short line; null where there is nothing to say. */
export function settingsState(
  id: ProfileSettingsCategoryId,
  { profile, guest, permission, device }: SettingsFacts,
): string | null {
  if (id === "notifications") {
    if (permission === "granted") return "Auf diesem Gerät erlaubt";
    if (permission === "denied") return "Auf diesem Gerät gesperrt";
    if (permission === "default") return "Auf diesem Gerät noch nicht erlaubt";
    return permission === "unsupported" ? "Auf diesem Gerät nicht möglich" : null;
  }
  if (id === "appearance") return device && `${device.theme}, Stil ${device.style}`;
  if (id === "alo-lokal") return device && `Schrift ${device.text}, Bewegung ${device.motion}`;
  if (id === "profile" && guest) return "Gastzugang, noch kein Konto";
  if (!profile) return null;
  switch (id) {
    case "profile":
      return profile.name?.trim() || "Noch kein Name";
    case "controls":
      return `Ton ${onOff(profile.sound)}, Vibration ${onOff(profile.haptics)}`;
    case "privacy":
      return profile.share ? "Freunde sehen deine Tageswerte" : "Deine Tageswerte siehst nur du";
    case "history":
      if (profile.streak < 1) return null;
      return profile.streak === 1
        ? "1 Tag in Folge trainiert"
        : `${profile.streak} Tage in Folge trainiert`;
    default:
      return null;
  }
}
