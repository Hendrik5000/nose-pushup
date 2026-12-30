import { useId, useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { SETTINGS_TURNS } from "@/lib/settings-state";
import { CategoryIcon } from "./SettingsCategoryRow";
import { settingsTone } from "./SettingsPieces";
import { Link } from "@tanstack/react-router";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import {
  PROFILE_SETTINGS_CATEGORIES,
  type ProfileSettingsCategoryId,
} from "@/lib/profile-settings";

export function SettingsActionsSidebar({
  activeCategoryId,
}: {
  activeCategoryId: ProfileSettingsCategoryId;
}) {
  const [expanded, setExpanded] = useState(false);
  const list = useId();
  return (
    <HomeAppMenuSidebar className="preferences-sidebar min-w-0 rounded-2xl border border-border/60 bg-card/50 p-3 lg:sticky lg:top-6">
      <nav aria-label="Einstellungsbereiche">
        <button
          type="button"
          className="flex items-center justify-between w-full min-h-11 px-2 text-sm font-semibold lg:hidden"
          aria-expanded={expanded}
          aria-controls={list}
          onClick={() => setExpanded(!expanded)}
        >
          Bereich wechseln <ChevronsUpDown size={18} aria-hidden="true" />
        </button>
        <h2 className="hidden lg:block mb-2 px-2 text-xs font-semibold text-muted-foreground">
          Einstellungen
        </h2>
        <ul
          id={list}
          className={`${expanded ? "grid" : "hidden"} lg:grid grid-cols-2 gap-1 lg:grid-cols-1`}
        >
          {PROFILE_SETTINGS_CATEGORIES.map((category) => (
            <li key={category.id}>
              <Link
                to="/settings/$category"
                params={{ category: category.id }}
                aria-current={activeCategoryId === category.id ? "page" : undefined}
                onClick={() => setExpanded(false)}
                data-settings-sidebar-category={category.id}
                {...settingsTone(SETTINGS_TURNS[category.id])}
                className="flex min-h-10 items-center rounded-xl px-2.5 py-2 text-sm font-medium leading-tight text-muted-foreground transition hover:bg-foreground/[0.04] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--menu-accent)] aria-[current=page]:bg-[var(--menu-accent-soft)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--menu-accent-text)]"
              >
                <CategoryIcon id={category.id} />
                <span>{category.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </HomeAppMenuSidebar>
  );
}
