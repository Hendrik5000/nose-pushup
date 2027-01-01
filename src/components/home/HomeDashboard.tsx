import { MiraMark } from "@/components/mira/MiraMark";
import { Link } from "@tanstack/react-router";
import { Dumbbell, LayoutGrid } from "lucide-react";
import { AloFog } from "@/components/alo/AloFog";
import { DayLine } from "./DayLine";
import { HomeLandscape } from "./HomeLandscape";
import { HomeWidgetPages } from "./HomeWidgetPages";
import { SpaceSwitch } from "./SpaceSwitch";
import { openAloTool } from "@/lib/alo-tools";
import { SPACES, useSpaceDashboardScope, useSpaces, type SpaceId } from "@/lib/spaces";
import { useEffect, useState } from "react";

import { useHomeDayData } from "@/hooks/useHomeDayData";
import { homeDashboardDayOfYear } from "@/lib/home-dashboard-date";
import { timeGreeting } from "@/lib/timetable";

import { DashboardGrid } from "@/components/dashboard/DashboardGrid";
import { DashboardBattleCard } from "@/components/DashboardBattleCard";
import { DashboardDayStatsCard } from "@/components/DashboardDayStatsCard";
import { DashboardNewsCard } from "@/components/DashboardNewsCard";
import { DashboardGamesCard } from "@/components/DashboardGamesCard";
import { DashboardNexusCard } from "@/components/DashboardNexusCard";
import { DashboardSuggestionsCard } from "@/components/DashboardSuggestionsCard";
import { DashboardTimetableCard } from "@/components/DashboardTimetableCard";
import { DashboardTasksCard } from "@/components/DashboardTasksCard";
import { PetCard } from "@/components/mira/PetCard";
import { DashboardWeekCard } from "@/components/DashboardWeekCard";
import { WeeklyVolumeCard } from "@/components/WeeklyVolumeCard";
import type {
  DashboardWidgetRender,
  LayoutItem,
  WidgetId,
  WidgetSize,
} from "@/lib/dashboard-layout";
import type { ReactNode } from "react";

/** Widgets, die das Home-Dashboard ohne Trainings-Seiten-Kontext ehrlich rendern kann. */
export const HOME_DASHBOARD_WIDGET_IDS = [
  "dayStats",
  "news",
  "games",
  "nexus",
  "weeklyVolume",
  "battleStats",
  "timetable",
  "suggestions",
  "tasks",
  "week",
  "pet",
] as const satisfies readonly WidgetId[];

/** Home's fresh/reset layout foregrounds real personal progress and the weekly chart. */
export const HOME_DASHBOARD_DEFAULT_LAYOUT: readonly LayoutItem[] = [
  { id: "dayStats", size: "md" },
  { id: "pet", size: "md" },
  { id: "weeklyVolume", size: "lg" },
  { id: "battleStats", size: "md" },
  { id: "timetable", size: "md" },
  { id: "tasks", size: "md" },
  { id: "week", size: "md" },
  { id: "suggestions", size: "md" },
  { id: "news", size: "md" },
  { id: "games", size: "md" },
  { id: "nexus", size: "md" },
];

/** Echte Alo-Bilder (liegen im Repo, werden bewusst ohne Fremdquelle genutzt). */
const HERO_IMAGES = [
  "/home-backgrounds/aurora.svg",
  "/home-backgrounds/dawn.svg",
  "/home-backgrounds/forest.svg",
  "/home-backgrounds/ocean.svg",
] as const;

function heroImageForToday(now: Date): string {
  const dayOfYear = homeDashboardDayOfYear(now);
  return HERO_IMAGES[dayOfYear % HERO_IMAGES.length];
}

function dateLabel(now: Date): string {
  return now.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}

function HomeDashboardHero({
  displayName,
  onOpenApps,
  space,
}: {
  displayName: string | null;
  space: SpaceId | null;
  onOpenApps?: () => void;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="studio-hero" data-space={space ?? undefined}>
      <HomeLandscape sky={space ? SPACES[space].sky : heroImageForToday(now)} />
      <AloFog />
      <div className="studio-intro">
        <p>{dateLabel(now)}</p>
        <h2 id="home-dashboard-heading">
          {timeGreeting(now)}
          {displayName && <span className="studio-hero-name">, {displayName}</span>}
        </h2>
        {space && <span>{SPACES[space].line}</span>}
      </div>
      <nav className="studio-actions" aria-label="Schnellzugriff" data-home-press-ignore="true">
        {onOpenApps && (
          <button
            type="button"
            onClick={onOpenApps}
            aria-haspopup="dialog"
            className="min-h-11 motion-safe:active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LayoutGrid aria-hidden="true" size={16} />
            Apps öffnen
          </button>
        )}
        {space ? (
          SPACES[space].shortcuts.map((shortcut) =>
            "to" in shortcut ? (
              <Link key={shortcut.label} to={shortcut.to}>
                {shortcut.label}
              </Link>
            ) : (
              <button
                key={shortcut.label}
                type="button"
                data-plain=""
                onClick={() => openAloTool(shortcut.tool)}
              >
                {shortcut.label}
              </button>
            ),
          )
        ) : (
          <>
            <Link to="/training">
              <Dumbbell aria-hidden="true" size={17} />
              Training
            </Link>
            <Link to="/gta6" className="studio-action-link">
              GTA VI Hub
            </Link>
            <Link to="/ai">
              <MiraMark size={16} />
              Mira fragen
            </Link>
          </>
        )}
      </nav>
    </div>
  );
}

export function HomeDashboard({
  userId,
  onOpenApps,
}: {
  userId: string;
  /** Alo 1.271: Direkter App-Einstieg aus dem Hero — öffnet das „App-Bereiche"-Menü. */
  onOpenApps?: () => void;
}) {
  // Alo 1.272: Ehrlicher Gruß aus echten Profildaten (gecachter Lese-Zugriff,
  // bewusst OHNE fallbackName — das Hero legt keine Profile an). Ohne Name
  // bleibt der Gruß ehrlich allgemein.
  const { displayName } = useHomeDayData(userId, { fallbackName: null });
  const { space } = useSpaces(userId);
  const activeSpaceScope = useSpaceDashboardScope(userId, space);
  const renderWidget = (id: WidgetId, _size: WidgetSize): DashboardWidgetRender<ReactNode> => {
    switch (id) {
      case "dayStats":
        return { body: <DashboardDayStatsCard userId={userId} />, hasRenderableContent: true };
      case "news":
        return { body: <DashboardNewsCard userId={userId} />, hasRenderableContent: true };
      case "games":
        return { body: <DashboardGamesCard />, hasRenderableContent: true };
      case "nexus":
        return { body: <DashboardNexusCard userId={userId} />, hasRenderableContent: true };
      case "weeklyVolume":
        return { body: <WeeklyVolumeCard userId={userId} />, hasRenderableContent: true };
      case "battleStats":
        return { body: <DashboardBattleCard userId={userId} />, hasRenderableContent: true };
      case "timetable":
        return { body: <DashboardTimetableCard userId={userId} />, hasRenderableContent: true };
      case "suggestions":
        return { body: <DashboardSuggestionsCard userId={userId} />, hasRenderableContent: true };
      case "tasks":
        return { body: <DashboardTasksCard userId={userId} />, hasRenderableContent: true };
      case "week":
        return { body: <DashboardWeekCard userId={userId} />, hasRenderableContent: true };
      case "pet":
        return { body: <PetCard userId={userId} />, hasRenderableContent: true };
      default:
        return { body: null, hasRenderableContent: false };
    }
  };

  return (
    <section aria-labelledby="home-dashboard-heading" className="studio-dashboard">
      <HomeDashboardHero displayName={displayName} onOpenApps={onOpenApps} space={space} />
      <SpaceSwitch userId={userId} onTimes={() => undefined} />
      <DayLine userId={userId} />
      {space && activeSpaceScope ? (
        <DashboardGrid
          key={activeSpaceScope}
          renderWidget={renderWidget}
          defaultLayout={SPACES[space].layout}
          layoutScopeId={activeSpaceScope}
          supportedIds={HOME_DASHBOARD_WIDGET_IDS}
          sectionNumber="01"
          customizeTitle={SPACES[space].name}
        />
      ) : (
        <HomeWidgetPages userId={userId} defaultLayout={HOME_DASHBOARD_DEFAULT_LAYOUT}>
          {(scope, edit) => (
            <DashboardGrid
              key={scope}
              renderWidget={renderWidget}
              defaultLayout={HOME_DASHBOARD_DEFAULT_LAYOUT}
              layoutScopeId={scope}
              supportedIds={HOME_DASHBOARD_WIDGET_IDS}
              sectionNumber="01"
              customizeTitle="Dein Dashboard"
              {...edit}
            />
          )}
        </HomeWidgetPages>
      )}
    </section>
  );
}
