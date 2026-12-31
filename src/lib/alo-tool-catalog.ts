import { ALO_TOOLS, type AloToolId } from "./alo-tools";
import { ALO_WORKSPACE_TOOLS, type AloWorkspaceToolId } from "./home-app-menus";
import { studios, type Tool } from "./studio";
import { TOOL_GROUPS, type AnyToolId } from "./tool-groups";

type Metadata = { title: string; description: string; aliases: string; group: string };
export type AloToolEntry = Readonly<
  Metadata &
    (
      | { kind: "small"; id: AloToolId }
      | { kind: "workspace"; id: AloWorkspaceToolId }
      | { kind: "studio"; id: Tool }
    )
>;
const group = (id: AnyToolId) =>
  TOOL_GROUPS.find((one) => (one.tools as readonly string[]).includes(id))?.label ?? "";
const STUDIO_ALIASES = {
  check: "verbindung mikrofon audio ton netz internet",
  pdf: "dokumente seiten zusammenführen verbinden sortieren drehen",
  image: "bild foto zuschneiden größe bearbeiten export",
  inbox: "teilen ablage text link datei share",
  qr: "qr-code barcode scanner lesen generieren",
  study: "schule lernen fokus lernkarten aufgaben",
  prompts: "vorlage prompt text mira",
  recipes: "rezepte kochen essen portionen einkaufen",
  board: "zeichnen skizze notiz whiteboard",
  travel: "reise buchung offline checkliste urlaub",
  score: "spiel abend punkte zähler score",
  clip: "zwischenablage clipboard text formatieren",
} satisfies Record<Tool, string>;

/** All 42 public built-in tool entries; admin tools and account-specific content are not included. */
export const ALO_TOOL_CATALOG: readonly AloToolEntry[] = Object.freeze([
  ...(Object.keys(ALO_TOOLS) as AloToolId[]).map((id) => ({
    id,
    kind: "small" as const,
    title: ALO_TOOLS[id].name,
    description: ALO_TOOLS[id].hint,
    aliases: ALO_TOOLS[id].words,
    group: group(id),
  })),
  ...ALO_WORKSPACE_TOOLS.map((entry) => ({
    id: entry.id,
    kind: "workspace" as const,
    title: entry.label,
    description: entry.description,
    aliases: entry.label,
    group: group(entry.id),
  })),
  ...(Object.keys(studios) as Tool[]).map((id) => ({
    id,
    kind: "studio" as const,
    title: studios[id][0],
    description: studios[id][1],
    aliases: STUDIO_ALIASES[id],
    group: group(id),
  })),
]);
