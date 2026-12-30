import {
  AppWindow,
  Bell,
  ChevronRight,
  CircleHelp,
  Dumbbell,
  History,
  Lock,
  Palette,
  ShieldCheck,
  UserRound,
  Users,
  Volume2,
  Database,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AloArtwork } from "@/components/alo/AloArtwork";
import type { ProfileSettingsCategoryId } from "@/lib/profile-settings";
import { getProfileSettingsCategory } from "@/lib/profile-settings";
import { SETTINGS_TURNS } from "@/lib/settings-state";
import { settingsTone } from "./SettingsPieces";

const CATEGORY_ICONS: Record<ProfileSettingsCategoryId, LucideIcon> = {
  profile: UserRound,
  apps: AppWindow,
  appearance: Palette,
  training: Dumbbell,
  community: Users,
  notifications: Bell,
  controls: Volume2,
  privacy: ShieldCheck,
  history: History,
  support: CircleHelp,
  security: Lock,
  "alo-lokal": Database,
};

export function CategoryIcon({ id }: { id: ProfileSettingsCategoryId }) {
  const Icon = CATEGORY_ICONS[id];
  return <Icon aria-hidden="true" size={18} className="shrink-0" />;
}

export function SettingsCategoryRow({
  categoryId,
  showSubtitle = true,
  state = null,
}: {
  categoryId: ProfileSettingsCategoryId;
  /** While searching, what the part is about; otherwise what is set right now. */
  showSubtitle?: boolean;
  state?: string | null;
}) {
  const category = getProfileSettingsCategory(categoryId)!;
  const Icon = CATEGORY_ICONS[categoryId];

  return (
    <Link
      to="/settings/$category"
      params={{ category: categoryId }}
      className="settings-category-row flex min-h-16 w-full items-center gap-3 p-3 text-left transition hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--menu-accent)]"
      aria-label={`${category.title} öffnen`}
      data-settings-category={categoryId}
      {...settingsTone(SETTINGS_TURNS[categoryId])}
    >
      <AloArtwork
        id={categoryId}
        className="settings-category-icon"
        fallback={<Icon className="h-5 w-5" aria-hidden="true" />}
      />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold text-foreground">
          {category.title}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {showSubtitle || !state ? category.subtitle : state}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
    </Link>
  );
}
