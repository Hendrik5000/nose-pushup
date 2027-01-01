import type { MiraMark } from "@/components/mira/MiraMark";
import type { CSSProperties, ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { getProfileSettingsCategory, type ProfileSettingsCategoryId } from "@/lib/profile-settings";
import { SETTINGS_TURNS } from "@/lib/settings-state";
import "./settings-pieces.css";

/** Goes on the element that wears the colour of a part of the settings. */
export const settingsTone = (turn: number) => ({
  "data-settings-tone": "",
  style: { "--settings-turn": turn } as CSSProperties,
});

/** What this page is about and how it is set right now. */
export function SettingsCover({
  id,
  state,
}: {
  id: ProfileSettingsCategoryId;
  state: string | null;
}) {
  const subtitle = getProfileSettingsCategory(id)?.subtitle;
  return (
    <div className="settings-cover" {...settingsTone(SETTINGS_TURNS[id])}>
      <AloArtwork id={id} fallback={null} />
      <p aria-live="polite">
        <strong>{state ?? subtitle}</strong>
        {state && <span>{subtitle}</span>}
      </p>
    </div>
  );
}

/** The coloured picture at the start of a row. */
export function SettingsIcon({
  icon: Icon,
  turn,
}: {
  icon: LucideIcon | typeof MiraMark;
  turn: number;
}) {
  return (
    <span className="settings-icon" aria-hidden="true" {...settingsTone(turn)}>
      <Icon />
    </span>
  );
}

/** What stands in a row that leads somewhere. The link or button around it is `settings-place`. */
export function SettingsPlace({
  icon,
  turn,
  title,
  children,
}: {
  icon: LucideIcon | typeof MiraMark;
  turn: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <SettingsIcon icon={icon} turn={turn} />
      <span className="settings-words">
        <strong>{title}</strong>
        <span>{children}</span>
      </span>
      <ChevronRight className="settings-place-way" aria-hidden="true" />
    </>
  );
}
