// Alo 1.265: Das Home zeigt jetzt das Dashboard statt nur der App-Kacheln.
// Alo 1.270: Der Home-Bildschirm IST das Dashboard — mit Bild-Hero (echte
// Alo-Assets), Datum, Kennzahlen, Stundenplan, Vorschlägen und den
// Zentrale-Widgets. Die Apps öffnen sich über das „App-Bereiche"-Menü
// (Kopfzeile) statt über Kacheln auf der Startseite.

import { LayoutGrid } from "lucide-react";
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
] as const satisfies readonly WidgetId[];

/** Home's fresh/reset layout foregrounds real personal progress and the weekly chart. */
export const HOME_DASHBOARD_DEFAULT_LAYOUT: readonly LayoutItem[] = [
  { id: "dayStats", size: "md" },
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
}: {
  displayName: string | null;
  onOpenApps?: () => void;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="relative isolate overflow-hidden rounded-3xl border border-border/60 bg-cover bg-center p-5 shadow-lg shadow-foreground/5 sm:p-7"
      style={{ backgroundImage: `url("${heroImageForToday(now)}")` }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-br from-background/95 via-background/85 to-background/75 backdrop-blur-md"
      />
      <div className="relative z-10 rounded-2xl border border-border/60 bg-gradient-to-br from-card/75 via-card/55 to-primary/5 p-4 shadow-sm backdrop-blur-xl transition-[border-color,box-shadow] hover:border-primary/20 hover:shadow-md sm:max-w-3xl sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {timeGreeting(now)}
          {displayName ? `, ${displayName}` : ""} · {dateLabel(now)}
        </p>
        <h2 id="home-dashboard-heading" className="mt-1 text-2xl font-bold tracking-tight">
          Dein Dashboard
        </h2>
        <p className="mt-1 text-sm text-muted-foreground sm:max-w-2xl sm:leading-relaxed">
          Echte Kennzahlen, News, Stundenplan und Schnellstarts — Apps öffnest du über das
          „App-Bereiche“-Menü oben.
        </p>
        {onOpenApps ? (
          <button
            type="button"
            onClick={onOpenApps}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-border/70 bg-card/70 px-4 text-sm font-semibold text-foreground shadow-sm backdrop-blur-md transition active:scale-[0.98] hover:border-primary/40 hover:bg-card/95 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LayoutGrid aria-hidden="true" className="size-4" />
            Apps öffnen
          </button>
        ) : null}
      </div>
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
      default:
        return { body: null, hasRenderableContent: false };
    }
  };

  return (
    <section aria-labelledby="home-dashboard-heading" className="mt-2">
      <HomeDashboardHero displayName={displayName} onOpenApps={onOpenApps} />
      <DashboardGrid
        renderWidget={renderWidget}
        defaultLayout={HOME_DASHBOARD_DEFAULT_LAYOUT}
        layoutScopeId={`home:${userId}`}
        supportedIds={HOME_DASHBOARD_WIDGET_IDS}
        sectionNumber="01"
        customizeTitle="Dein Dashboard"
      />
    </section>
  );
}
