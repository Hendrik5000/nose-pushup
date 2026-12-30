import type { LayoutItem, WidgetId } from "./dashboard-layout";
import type { HomeWidgetPages } from "./home-widget-pages";

export type HomeSpaceId = "school" | "gym" | "gaming" | "night";
export type HomeSpaceTemplate = {
  id: HomeSpaceId;
  name: string;
  description: string;
  layout: readonly LayoutItem[];
};

/** Only existing Home widgets. No additional data access, synthetic stats or new app routes. */
export const HOME_SPACE_TEMPLATES = [
  {
    id: "school",
    name: "School Space",
    description: "Stundenplan, Aufgaben und Woche",
    layout: [
      { id: "timetable", size: "lg" },
      { id: "tasks", size: "lg" },
      { id: "week", size: "md" },
    ],
  },
  {
    id: "gym",
    name: "Gym Space",
    description: "Tagesziel, Wochenvolumen und Battles",
    layout: [
      { id: "dayStats", size: "lg" },
      { id: "weeklyVolume", size: "lg" },
      { id: "battleStats", size: "md" },
    ],
  },
  {
    id: "gaming",
    name: "Gaming Space",
    description: "Spiele, Nexus und Duelle",
    layout: [
      { id: "games", size: "lg" },
      { id: "nexus", size: "md" },
      { id: "battleStats", size: "md" },
    ],
  },
  {
    id: "night",
    name: "Night Space",
    description: "Aufgaben, Wochenblick und Alo Pet",
    layout: [
      { id: "tasks", size: "md" },
      { id: "week", size: "md" },
      { id: "pet", size: "md" },
    ],
  },
] as const satisfies readonly HomeSpaceTemplate[];

export function homeSpaceLayout(id: HomeSpaceId, supportedIds: readonly WidgetId[]): LayoutItem[] {
  const template = HOME_SPACE_TEMPLATES.find((space) => space.id === id);
  if (!template || !template.layout.every((widget) => supportedIds.includes(widget.id)))
    throw Error("Diese Space-Vorlage ist hier nicht verfügbar.");
  return template.layout.map(({ id, size }) => ({ id, size }));
}

/** A shortcut and a newly created template page share the same arrangement. */
export const homeSpacePageId = (id: HomeSpaceId) => "p:space-" + id;

/** The original template release used random page IDs. Reuse an existing page with
 * its exact template name, including an archived page (still reachable by the shortcut).
 * No renaming, reordering or migration of existing pages is necessary. */
export function linkedHomeSpacePage(pages: HomeWidgetPages, id: HomeSpaceId) {
  const name = HOME_SPACE_TEMPLATES.find((template) => template.id === id)?.name.toLowerCase();
  return name ? pages.pages.find((page) => page.name.toLowerCase() === name) : undefined;
}
