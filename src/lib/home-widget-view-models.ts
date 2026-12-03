/**
 * Alo 1.243: Reine Widget-ViewModels für den Home-Bildschirm.
 * Die komplette Widget-Anzeige-Logik läuft als pure Funktion außerhalb der
 * Komponente - so kann index.tsx die Modelle per useMemo nur bei echten
 * Datenänderungen neu berechnen statt bei jedem Render (Tippfeld, Drag, Status).
 * Ehrliche Leer-/Fehlerzustände bleiben erhalten, nichts wird erfunden.
 */
import {
  formatHealthTodayParts,
  formatStreakLine,
  formatWeeklyWorkoutLine,
  type HomeAiStatus,
  type HomeHealthToday,
} from "@/lib/home-day-widgets";
import { HOME_WIDGET_CATALOG, type HomeWidgetId } from "@/lib/home-widget-registry";
import type { MarketplacePublishedInstall } from "@/lib/marketplace-authoring";

export type HomeWidgetLink = {
  to: "/chat" | "/marketplace" | "/postfach";
  label: string;
};

export type HomeWidgetViewModel = {
  title: string;
  body: string;
  link: HomeWidgetLink | null;
};

/** Alles, was die Widget-Anzeige braucht - sonst nichts. */
export type HomeWidgetContext = Readonly<{
  healthToday: HomeHealthToday | null;
  streak: number;
  weeklyWorkouts: number | null;
  dailyReps: number | null;
  dailyGoal: number;
  postfach: Readonly<{ available: boolean; unreadCount: number }>;
  nexusUnread: number | null;
  aiStatus: HomeAiStatus | null;
  installs: readonly MarketplacePublishedInstall[];
}>;

export function homeWidgetViewModel(
  widgetId: HomeWidgetId,
  ctx: HomeWidgetContext,
): HomeWidgetViewModel {
  switch (widgetId) {
    case "health-today": {
      const parts = ctx.healthToday ? formatHealthTodayParts(ctx.healthToday) : [];
      return {
        title: "Health heute",
        body: parts.length > 0 ? parts.join(" · ") : "Keine Messwerte für heute.",
        link: null,
      };
    }
    case "fitness-week": {
      const workoutLine =
        ctx.weeklyWorkouts !== null ? formatWeeklyWorkoutLine(ctx.weeklyWorkouts) : null;
      const streakLine = formatStreakLine(ctx.streak);
      return {
        title: "Training & Streak",
        body: [
          workoutLine ?? "Keine Trainingsdaten diese Woche.",
          streakLine ?? "Noch kein Streak.",
        ].join(" · "),
        link: null,
      };
    }
    case "daily-goal": {
      if (ctx.dailyGoal <= 0) {
        return { title: "Tagesziel", body: "Kein Tagesziel gesetzt.", link: null };
      }
      if (ctx.dailyReps === null) {
        return { title: "Tagesziel", body: "Unbekannter Stand.", link: null };
      }
      return {
        title: "Tagesziel",
        body:
          ctx.dailyReps >= ctx.dailyGoal
            ? `Ziel erreicht: ${ctx.dailyReps} / ${ctx.dailyGoal} Wiederholungen`
            : `${ctx.dailyReps} / ${ctx.dailyGoal} Wiederholungen heute`,
        link: null,
      };
    }
    case "postfach-unread":
      return {
        title: "Postfach ungelesen",
        body: !ctx.postfach.available
          ? "Postfach nicht verfügbar."
          : ctx.postfach.unreadCount === 0
            ? "Alles gelesen."
            : `${ctx.postfach.unreadCount} ungelesene Nachrichten`,
        link:
          ctx.postfach.available && ctx.postfach.unreadCount > 0
            ? { to: "/postfach", label: "Postfach öffnen" }
            : null,
      };
    case "nexus-unread":
      return {
        title: "Nexus ungelesen",
        body:
          ctx.nexusUnread === null
            ? "Unbekannter Stand."
            : ctx.nexusUnread === 0
              ? "Alles gelesen."
              : `${ctx.nexusUnread} ungelesene Nachrichten`,
        link:
          ctx.nexusUnread !== null && ctx.nexusUnread > 0
            ? { to: "/chat", label: "Nexus öffnen" }
            : null,
      };
    case "ai-status":
      return {
        title: "KI-Status",
        body: ctx.aiStatus
          ? `${ctx.aiStatus.provider} · ${ctx.aiStatus.model}`
          : "Kein KI-Anbieter aktiv.",
        link: null,
      };
    case "installed-apps": {
      const installs = ctx.installs;
      const names = installs
        .map((install) => install.manifestName ?? `Alo-App ${install.appId.slice(0, 8)}`)
        .slice(0, 4);
      return {
        title: "Meine Apps",
        body:
          installs.length === 0
            ? "Noch keine Marketplace-Apps installiert."
            : `${names.join(" · ")}${installs.length > names.length ? ` · +${installs.length - names.length} weitere` : ""}`,
        link: { to: "/marketplace", label: "Marketplace öffnen" },
      };
    }
  }
}

/** Alle Widget-Modelle in einem Durchgang - Grundlage für das useMemo in index.tsx. */
export function computeHomeWidgetViewModels(
  ctx: HomeWidgetContext,
): Record<HomeWidgetId, HomeWidgetViewModel> {
  const models = {} as Record<HomeWidgetId, HomeWidgetViewModel>;
  for (const entry of HOME_WIDGET_CATALOG) {
    models[entry.id] = homeWidgetViewModel(entry.id, ctx);
  }
  return models;
}
