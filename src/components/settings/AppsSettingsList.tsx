import { MiraMark } from "@/components/mira/MiraMark";
import { Bell, Gamepad2, HeartPulse } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { APP_SETTINGS_ENTRIES, type SearchableAppSettingsId } from "@/lib/app-settings";
import { SettingsPlace } from "./SettingsPieces";

const APPS = {
  mira: { icon: MiraMark, turn: 115 },
  health: { icon: HeartPulse, turn: -40 },
  alarm: { icon: Bell, turn: -160 },
} as const;

export function AppsSettingsList({ only }: { only?: readonly SearchableAppSettingsId[] } = {}) {
  return (
    <nav aria-label="Apps mit eigenen Einstellungen">
      {APP_SETTINGS_ENTRIES.filter((entry) => !only || only.includes(entry.id)).map((entry) => {
        const row = (
          <SettingsPlace {...APPS[entry.id]} title={entry.title}>
            {entry.description}
          </SettingsPlace>
        );
        return entry.id === "alarm" ? (
          <Link
            key={entry.id}
            to="/alarm"
            aria-label="Wecker-Einstellungen öffnen"
            className="settings-place"
          >
            {row}
          </Link>
        ) : (
          <Link
            key={entry.id}
            to="/settings/apps/$appId"
            params={{ appId: entry.id }}
            search={{ from: "/settings/apps" }}
            aria-label={`${entry.title}-Einstellungen öffnen`}
            className="settings-place"
          >
            {row}
          </Link>
        );
      })}
      {(!only || only.includes("games")) && (
        <Link
          to="/settings/apps/$appId"
          params={{ appId: "games" }}
          search={{ from: "/settings/apps" }}
          className="settings-place"
          aria-label="Spieleinstellungen öffnen"
        >
          <SettingsPlace icon={Gamepad2} turn={170} title="Spiele">
            Darstellung und Steuerung je Spiel
          </SettingsPlace>
        </Link>
      )}
    </nav>
  );
}
