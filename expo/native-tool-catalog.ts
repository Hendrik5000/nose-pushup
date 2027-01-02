import { ALO_TOOLS, ALO_WORKSPACE_TOOLS, studios, TOOL_GROUPS } from "./tool-registry";
import { matchesWorkspaceTool } from "./workspace-tool-search";

export type NativeToolAvailability = "available" | "partial" | "unavailable";
export type NativeToolEntry = {
  id: string;
  label: string;
  description: string;
  words: string;
  turn: number;
  dialogTurn: number;
  status: NativeToolAvailability;
};
const availability: Readonly<Record<string, NativeToolAvailability>> = {
  universe: "partial",
  max: "partial",
  plates: "available",
  warmup: "available",
  clip: "available",
  check: "partial",
  shopping: "partial",
  countdown: "partial",
  recipes: "partial",
  grades: "partial",
  cards: "partial",
  race: "partial",
  wheel: "partial",
  metronome: "partial",
  score: "partial",
  life: "partial",
  world: "partial",
  sleepfit: "partial",
  muscles: "partial",
  body: "partial",
  boss: "partial",
  arcade: "partial",
  duel: "partial",
  food: "partial",
  board: "partial",
  pdf: "partial",
  freetime: "partial",
  study: "partial",
  image: "partial",
  prompts: "partial",
  travel: "partial",
  inbox: "partial",
  search: "partial",
  capture: "partial",
  collections: "partial",
  shortcuts: "partial",
  today: "partial",
  spaces: "partial",
  privacy: "partial",
  qr: "partial",
  diary: "partial",
  capsule: "partial",
};

// Match Web tools.css data-area for actual dialogs; keep the catalogue group hue.
const smallDialogTurns: Readonly<Record<string, number>> = {
  training: 0,
  health: -70,
  school: 60,
  daily: 130,
  play: 90,
};

export const nativeToolGroups = TOOL_GROUPS.map(({ id, label, turn, tools }) => ({
  id,
  label,
  turn,
  tools: tools.map((key): NativeToolEntry => {
    const small = Object.hasOwn(ALO_TOOLS, key) ? ALO_TOOLS[key as keyof typeof ALO_TOOLS] : null;
    const workspace = ALO_WORKSPACE_TOOLS.find((item) => item.id === key);
    const studio = Object.hasOwn(studios, key) ? studios[key as keyof typeof studios] : null;
    if (!small && !workspace && !studio) throw Error("Unknown Web tool");
    return {
      id: key,
      label: small?.name ?? workspace?.label ?? studio![0],
      description: small?.hint ?? workspace?.description ?? studio![1],
      words: small?.words ?? "",
      turn,
      dialogTurn: small ? (smallDialogTurns[small.area] ?? 0) : turn,
      status: Object.hasOwn(availability, key) ? availability[key] : "unavailable",
    };
  }),
}));
export const nativeTools = nativeToolGroups.flatMap((group) => group.tools);
const byId = new Map(nativeTools.map((tool) => [tool.id, tool]));
export function nativeTool(id: unknown) {
  return typeof id === "string" ? (byId.get(id) ?? null) : null;
}
export function supportedTool(id: unknown) {
  const tool = nativeTool(id);
  return tool !== null && tool.status !== "unavailable";
}
export function searchNativeTools(query: string) {
  return nativeTools.filter((tool) =>
    matchesWorkspaceTool(
      {
        id: tool.id,
        label: tool.label,
        description: tool.description + " " + tool.words,
      },
      query,
    ),
  );
}
export function validNativeToolPreferences(value: unknown, limit: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every((id) => typeof id === "string" && byId.has(id)) &&
    new Set(value).size === value.length
  );
}
export function toggleToolFavorite(ids: string[], id: string) {
  if (!validNativeToolPreferences(ids, 6) || !supportedTool(id)) return ids;
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length < 6 ? [...ids, id] : ids;
}
export function rememberNativeTool(ids: string[], id: string) {
  if (!validNativeToolPreferences(ids, 4) || !supportedTool(id)) return ids;
  return [id, ...ids.filter((x) => x !== id)].slice(0, 4);
}
