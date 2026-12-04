// Alo 1.265: Das Home zeigt jetzt das Dashboard statt nur der App-Kacheln.
// Die Start-Übersicht nutzt denselben anpassbaren Widget-Grid (dieselbe
// Layout-Konfiguration wie die Trainings-Übersicht) mit den Widgets, die ohne
// Trainings-Seiten-Kontext laufen: News & Aktivität, Spiele, Nexus-Vorschau und
// Wochen-Volumen — alles ausschließlich echte Daten. Der App-Hub bleibt darunter
// als Navigation erhalten.

import { DashboardGrid } from "@/components/dashboard/DashboardGrid";
import { DashboardNewsCard } from "@/components/DashboardNewsCard";
import { DashboardGamesCard } from "@/components/DashboardGamesCard";
import { DashboardNexusCard } from "@/components/DashboardNexusCard";
import { WeeklyVolumeCard } from "@/components/WeeklyVolumeCard";
import type { WidgetId, WidgetSize } from "@/lib/dashboard-layout";
import type { ReactNode } from "react";

/** Widgets, die das Home-Dashboard ohne Trainings-Kontext ehrlich rendern kann. */
export const HOME_DASHBOARD_WIDGET_IDS = [
  "news",
  "games",
  "nexus",
  "weeklyVolume",
] as const satisfies readonly WidgetId[];

export function HomeDashboard({ userId }: { userId: string }) {
  const renderWidget = (id: WidgetId, _size: WidgetSize): ReactNode => {
    switch (id) {
      case "news":
        return <DashboardNewsCard userId={userId} />;
      case "games":
        return <DashboardGamesCard />;
      case "nexus":
        return <DashboardNexusCard userId={userId} />;
      case "weeklyVolume":
        return <WeeklyVolumeCard userId={userId} />;
      default:
        return null;
    }
  };

  return (
    <section aria-labelledby="home-dashboard-heading" className="mt-2">
      <h2 id="home-dashboard-heading" className="text-lg font-bold">
        Dein Dashboard
      </h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Echte Kennzahlen, News und Schnellstarts — anpassbar wie die Trainings-Übersicht (gleiche
        Anordnung auf beiden Seiten).
      </p>
      <DashboardGrid
        renderWidget={renderWidget}
        supportedIds={HOME_DASHBOARD_WIDGET_IDS}
        sectionNumber="01"
        customizeTitle="Dein Dashboard"
      />
    </section>
  );
}
