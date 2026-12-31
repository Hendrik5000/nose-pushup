import type { AloToolId } from "./alo-tools";
import type { AloWorkspaceToolId } from "./home-app-menus";
import type { Tool } from "./studio";

export type AnyToolId = AloToolId | AloWorkspaceToolId | Tool;

/** Every tool stands in exactly one group. `turn` is the colour, in degrees from the chosen one. */
export const TOOL_GROUPS = [
  {
    id: "play",
    label: "Spielen und wachsen",
    turn: 90,
    tools: ["arcade", "duel", "universe", "world", "life", "capsule"],
  },
  {
    id: "daily",
    label: "Alltag",
    turn: 130,
    tools: ["shopping", "countdown", "diary", "spaces", "recipes", "travel", "score"],
  },
  {
    id: "keep",
    label: "Merken und finden",
    turn: 180,
    tools: ["capture", "search", "today", "collections", "inbox", "shortcuts"],
  },
  {
    id: "school",
    label: "Schule und Lernen",
    turn: 60,
    tools: ["grades", "cards", "study", "freetime", "board", "prompts"],
  },
  {
    id: "training",
    label: "Training und Körper",
    turn: 0,
    tools: [
      "warmup",
      "max",
      "plates",
      "metronome",
      "race",
      "boss",
      "wheel",
      "muscles",
      "food",
      "body",
      "sleepfit",
    ],
  },
  {
    id: "files",
    label: "Dateien und Gerät",
    turn: -70,
    tools: ["pdf", "image", "qr", "clip", "check", "privacy"],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  turn: number;
  tools: readonly AnyToolId[];
}[];

export const toolTurn = (id: AnyToolId): number =>
  TOOL_GROUPS.find(({ tools }) => (tools as readonly string[]).includes(id))?.turn ?? 0;

const KNOWN_TOOLS = new Set<unknown>(
  TOOL_GROUPS.flatMap(({ tools }) => tools as readonly string[]),
);
export const isKnownTool = (id: unknown): id is AnyToolId => KNOWN_TOOLS.has(id);

const RECENT = 4;
/** The tools used last, newest first. Unknown and doubled entries are dropped. */
export function recentTools(raw: string | null, id?: AnyToolId): AnyToolId[] {
  let saved: unknown;
  try {
    saved = JSON.parse(raw ?? "[]");
  } catch {
    saved = [];
  }
  return [...new Set([id, ...(Array.isArray(saved) ? saved : [])].filter(isKnownTool))].slice(
    0,
    RECENT,
  ) as AnyToolId[];
}
