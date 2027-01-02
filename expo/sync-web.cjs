// Run in the Expo directory. Only explicitly shared, platform-neutral modules are copied.
const fs = require("node:fs");
const path = require("node:path");
const prettier = require("prettier");
const root = path.join(__dirname, "../src/lib");
const modules = [
  "football",
  "axo-bakery-links",
  "gta6-places",
  "gta6-vehicles",
  "gta6-catalog",
  "marketplace-search",
  "marketplace-collections",
  "marketplace-calculator",
  "conversation-layout",
  "space-schedule",
  "universe",
  "mira-history-search",
  "mira-session-activity",
  "mira-voice-transcript",
  "mira-reply-preferences",
  "alo-calendar-day",
  "nexus-images",
  "nexus-notifications",
  "rest-timer",
  "mira-reveal-plan",
  "mira-followup-suggestions",
  "mira-answer-markdown",
  "foods",
  "arcade",
  "friend-code",
  "level",
  "programs",
  "profile-settings",
  "spotlight-answer",
  "studio-text",
  "race",
  "mira-race-operation",
  "training-tools",
  "training-dates",
  "workout-plans",
  "workout-wheel",
  "strength-rank",
  "life-rpg",
  "mira-strength-operation",
  "studio-recipe",
  "mira-recipe-operation",
  "mira-local-metric",
  "mira-visual-answer",
  "season-events",
  "exercise-catalog",
  "body-model",
  "muscles",
  "exercises",
  "workspace-tool-search",
  "shopping",
  "countdown",
];
const read = (name) => fs.readFileSync(path.join(root, name + ".ts"), "utf8");
const sources = modules.map((name) => [name + ".ts", read(name)]);
// Hermes does not support lookbehind. Capture the first sentence delimiter instead.
const title = read("../apps/mira/mira-chat-title").replace(
  String.raw`normalized.split(/(?<=[!?])\s+|(?<=\.)\s+(?=\p{Lu})/u, 1)[0] ?? normalized`,
  String.raw`normalized.replace(/([!?])\s+[\s\S]*|(\.)\s+(?=\p{Lu})[\s\S]*/u, (_, a, b) => a || b)`,
);
if (title.includes("(?<=")) throw Error("Review native title parser");
sources.push(["mira-chat-title.ts", title]);
const health = fs.readFileSync(path.join(__dirname, "health-data.ts"), "utf8");
const start = health.indexOf("export function localDay(");
const days = read("health-days");
const header = days.indexOf("export type HealthDayEntry");
const sleep = read("sleep-log").match(/^export const SLEEP_GOAL_HOURS\s*=\s*\d+(?:\.\d+)?;/m);
if (start < 0 || header < 0 || !sleep)
  throw Error("Health exports changed. Check the native adapter.");
sources.push([
  "health-data.ts",
  ["format-number", "health-entry", "health-glance"].map(read).join("") +
    sleep[0] +
    "\n\n" +
    days.slice(header) +
    "\n" +
    health.slice(start),
]);
const skies = Object.fromEntries(
  ["dawn", "forest", "ocean", "aurora"].map((name) => [
    name,
    fs.readFileSync(path.join(root, "../../public/home-backgrounds", name + ".svg"), "utf8"),
  ]),
);
sources.push(["skies.json", JSON.stringify(skies, null, 2) + "\n"]);
function between(src, first, last) {
  const a = src.indexOf(first),
    b = src.indexOf(last, a + first.length);
  if (a < 0 || b < 0) throw Error("Check Marketplace source: " + first);
  return src.slice(a, b);
}
const sleepLog = read("sleep-log");
sources.push([
  "sleep-week.ts",
  between(sleepLog, "export type SleepLogEntry", "export function clampHours") +
    between(sleepLog, "export function recordedSleepHours", "/** Explicitly remove the quality") +
    between(read("extra-features"), "export function sleepDebtHours", "// ——— PR toast tracking"),
]);
// Reuse Web parsing without browser storage or account access.
const watchSource = read("smartwatch");
sources.push([
  "watch-file.ts",
  'import { localDateKey } from "./training-dates.ts";\n' +
    between(watchSource, "export type WatchSnapshot", "const DEVICES_KEY") +
    between(watchSource, "export function parseStepsCsv", "export function formatRelativeSync") +
    read("smartwatch-sync").slice(read("smartwatch-sync").indexOf("export type WatchImportRow")),
]);
sources.push([
  "watch-brands.ts",
  between(watchSource, "export type WatchBrand", "export type WatchDevice") +
    between(watchSource, "export const WATCH_BRANDS", "function uid()").replace(
      /^\s*storeUrl: .*$/gm,
      "",
    ),
]);
// Read only curated code-news records. Preserve the existing package exclusion gate:
// omit whole excluded records, never change the verifier or disguise their strings.
const webNews = between(
  read("alo-news"),
  "export const ALO_CODE_NEWS",
  "export const ALO_NEWS_ARCHIVE_AS_OF",
);
const newsPrefix = "export const ALO_CODE_NEWS: readonly CodeNews[] = [\n";
const newsBlocks = webNews.match(/^  \{[\s\S]*?^  \},$/gm) ?? [];
if (!newsBlocks.length || webNews.trim() !== (newsPrefix + newsBlocks.join("\n") + "\n];").trim())
  throw Error("Review native News archive source format");
const nativeNews = newsBlocks.filter((entry) => !/\b(?:neonhain|city-drive)\b/i.test(entry));
if (!nativeNews.length) throw Error("No supported Native News archive entries");
sources.push([
  "news-archive.ts",
  [
    "// Generated from the web News archive. Do not edit by hand.",
    'import type { CodeNews } from "./news-data";',
    newsPrefix + nativeNews.join("\n") + "\n];",
    "export const ALO_NEWS_ARCHIVE_AS_OF = ALO_CODE_NEWS[0].date;",
  ].join("\n"),
]);
// Only static Web tool metadata; no browser runtime, storage or external actions.
function nativeToolRegistry() {
  const small = between(read("alo-tools"), "export const ALO_TOOLS", "export type AloToolId");
  const studio = between(read("studio"), "export const studios", "export type Tool");
  const workspace =
    between(
      read("home-app-menus"),
      "export const ALO_WORKSPACE_TOOLS",
      " as const satisfies readonly {",
    ).replace(/^    icon: [A-Za-z]+,\n/gm, "") + " as const;\n";
  const type =
    'type AnyToolId = keyof typeof ALO_TOOLS | keyof typeof studios | (typeof ALO_WORKSPACE_TOOLS)[number]["id"];';
  const groups = between(read("tool-groups"), "export const TOOL_GROUPS", "export const toolTurn");
  if (workspace.includes("icon:")) throw Error("Review native tool catalog icons");
  return [small, studio, workspace, type, groups].join("\n");
}
sources.push(["tool-registry.ts", nativeToolRegistry()]);
// The score calculation is the final, platform-neutral Web export.
const cropSource = read("studio");
sources.push([
  "studio-crop.ts",
  between(cropSource, "export function cropTo(", "export type Tone"),
]);
const scoreSource = read("studio");
const scoreboardStart = scoreSource.indexOf("export function scoreboard(");
if (
  scoreboardStart < 0 ||
  !scoreSource.slice(scoreboardStart).trimEnd().endsWith("}") ||
  (scoreSource.slice(scoreboardStart).match(/^export /gm) ?? []).length !== 1
)
  throw Error("Review shared score calculation");
sources.push(["studio-score.ts", scoreSource.slice(scoreboardStart)]);

// The two type-only Web dependencies are projected into their exact used structural shapes.
const school = read("school-tools");
if (
  !school.includes('import type { CalendarEntry } from "./alo-calendar";') ||
  !school.includes('import type { GradeRow } from "./alo-lists";')
)
  throw Error("Review shared school-tool types");
sources.push([
  "school-tools.ts",
  school
    .replace(
      'import type { CalendarEntry } from "./alo-calendar";',
      "type CalendarEntry = { time: string };",
    )
    .replace(
      'import type { GradeRow } from "./alo-lists";',
      "type GradeRow = { value: number; weight: number };",
    ),
]);
// Copy only game rules and path data, never the HTML or browser runtime.
sources.push([
  "cali-paths.ts",
  between(read("calisthenics"), "export type CaliUnit", "export type FatigueLevel"),
]);
sources.push([
  "recovery-calendar.ts",
  read("recovery-calendar")
    .replace('"./calisthenics"', '"./cali-paths.ts"')
    .replace('"./training-dates"', '"./training-dates.ts"'),
]);
// Native and Web use the same search, recency, units, skill progress and exercise families.
for (const name of ["exercise-library", "exercise-tone", "workout-history"])
  sources.push([name + ".ts", read(name).replace('"./calisthenics"', '"./cali-paths"')]);
sources.push(["sports-catalog.ts", read("sports-catalog").replace("@/lib/football", "./football")]);
sources.push([
  "nexus-hue.ts",
  between(
    read("nexus-bubbles"),
    "export function nexusHue",
    "export function groupNexusReactions",
  ).split("\n}")[0] + "\n}",
]);
sources.push([
  "nexus-date.ts",
  read("nexus-conversation-view").slice(
    read("nexus-conversation-view").indexOf("export function nexusDayKey"),
  ),
]);
sources.push([
  "settings-turns.ts",
  between(
    read("settings-state"),
    "export const SETTINGS_TURNS",
    "export type SettingsFacts",
  ).replace(": Record<ProfileSettingsCategoryId, number>", ""),
]);
sources.push([
  "nexus-groups.ts",
  'import {nexusDayKey} from "./nexus-date";\ntype LocalMessage = {id:string;user_id:string;created_at:string};\n' +
    between(read("nexus-bubbles"), "const GROUP_GAP_MS", "/** Nothing but a picture"),
]);
const chess = fs.readFileSync(path.join(__dirname, "../private-game-preview/chess.html"), "utf8");
const logic = between(chess, "const pieceValues=", "window.AloChessBot")
  .replace("function chooseBotMove(", "export function* botCandidates(")
  .replace(
    "for(const candidate of moves){if(!applyCandidate(chess,candidate))continue;const score=",
    "for(const candidate of moves){yield; if(!applyCandidate(chess,candidate))continue;const score=",
  );
if (!logic.includes("yield;") || /document|window/.test(logic))
  throw Error("Review native chess engine");
sources.push([
  "chess-web.js",
  [
    "export " + between(chess, "const pieceArt=", "function drawPiece"),
    logic,
    "export " +
      between(read("chess-practice"), "const PRACTICE_PUZZLES", "const other").replace(
        ": readonly PracticePuzzle[]",
        "",
      ),
  ]
    .join("\n")
    .trimEnd() + "\n",
]);
const market = read("marketplace"),
  interest = read("marketplace-interests");
const tags = read("marketplace-taglines");
const component = (file) =>
  fs.readFileSync(path.join(root, "../components", file + ".tsx"), "utf8");
const icons = component("marketplace/MarketplaceAppCatalog");
sources.push([
  "catalog.ts",
  [
    "export " +
      between(market, "const BUNDLED_MARKETPLACE_CATALOG", " as const satisfies") +
      " as const;",
    "export " + between(tags, "const TAGLINES:", ";\n") + ";",
    "export " + between(icons, "const officialArtwork:", ";\n") + ";",
    between(
      interest,
      "export const MARKETPLACE_INTERESTS",
      "export function marketplaceInterestsKey",
    ),
    interest.slice(interest.indexOf("export function toggleMarketplaceInterest")),
  ].join("\n"),
]);
const gameSource = read("games-catalog");
const gameList = between(
  gameSource,
  "export const ALO_GAMES",
  '    game: "neonhain-city-drive"',
).trimEnd();
if (!gameList.endsWith("{")) throw Error("Review native game list");
sources.push([
  "games.js",
  gameList.slice(0, -1).trimEnd().replace("ALO_GAMES: readonly AloGameEntry[]", "games") +
    "\n]);\n",
]);
const day = read("alo-day");
sources.push([
  "game-shelf.ts",
  [
    between(gameSource, "export const GAME_INPUT_OPTIONS", "/**"),
    between(gameSource, "export type AloGameEntry", "export const ALO_GAMES").replace(
      "PrivateGameId",
      "string",
    ),
    gameSource.slice(gameSource.indexOf("export function filterGamesByInput")),
    day.slice(day.indexOf("export const shelves")),
  ].join("\n"),
]);
const drawing = between(
  component("alo/AloArtwork"),
  "function drawing",
  "export function AloArtwork",
).replace(/    case "neonhain-city-drive":[\s\S]*?(?=    case )/, "");
const cover = component("games/GameCover");
const art = [
  'import React,{useId,type ReactNode} from "react";',
  'import Svg,{Circle,Ellipse,Path,Rect,G,LinearGradient,Stop,Defs} from "react-native-svg";',
  drawing,
  'export function Illustration({id,color,size=48}:{id:string;color:string;size?:number}){const art=drawing(id);return <Svg width={size} height={size*40/48} viewBox="0 0 48 40" color={color} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{art??drawing("tools")}</Svg>}',
  "const SCENES: Record<string,{sky:string[],art:ReactNode}>={",
  between(cover, '  "neon-starfighter": {', "  gta6: {"),
  "};",
  cover
    .slice(cover.indexOf("export function GameCover"))
    .replace("const sky = useId();", 'const sky = "s"+useId().replace(/[^a-z0-9]/gi,"");')
    .replace(/return <span.*?span>;/, "return null;")
    .replace('className="alo-game-cover"', 'width="100%" height="100%"')
    .replace('aria-hidden="true"', "")
    .replace('focusable="false"', "")
    .replace("<linearGradient", "<Defs><linearGradient")
    .replace("</linearGradient>", "</linearGradient></Defs>"),
]
  .join("\n")
  .replace(
    /<(\/?)(svg|circle|ellipse|path|rect|g|linearGradient|stop)\b/g,
    (_, slash, id) => "<" + slash + id[0].toUpperCase() + id.slice(1),
  );
sources.push(["MarketArt.tsx", art.replace(/ +$/gm, "")]);
// The project-wide toolbox includes material explicitly excluded from Android.
const codeSkills = read("alo-code/skills");
const withoutToolbox = between(
  codeSkills,
  "export type CodeSkill",
  '  {\n    id: "alo-werkzeugkiste",',
);
const rest = codeSkills.indexOf("  {\n    id:", codeSkills.indexOf("steps: wholeToolbox()"));
if (rest < 0) throw Error("Check Code skill list");
sources.push(["work-skills.ts", withoutToolbox + codeSkills.slice(rest)]);
sources.push([
  "work-repository.ts",
  between(
    read("alo-code-repository-preference"),
    "export function validCodeRepository",
    "export const codeRepositoryKey",
  ),
]);
sources.push(["gym-calendar.ts", read("../apps/training/gym-calendar")]);
// Keep the Web summit, star field, tower and generated window paths in sync.
let scenes = fs.readFileSync(path.join(root, "../components/alo/HorizonScenes.tsx"), "utf8");
scenes = scenes
  .slice(scenes.indexOf("/** Mira's agent"))
  .replaceAll("Land() {", "Land({light=false}) { const colors=light?day:nightfall;")
  .replaceAll(
    "<HorizonLand>",
    '<Svg width="100%" height="100%" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice">',
  )
  .replaceAll("</HorizonLand>", "</Svg>")
  .replaceAll('className="alo-horizon-disc"', "")
  .replaceAll(
    'className="alo-horizon-stars"',
    'fill="none" stroke={light?"transparent":"#dcecff"} strokeWidth={3} strokeLinecap="round" opacity={0.7}',
  )
  .replaceAll(
    'className="alo-horizon-way"',
    'fill="none" stroke={colors.disc} strokeWidth={4} strokeLinecap="round" strokeDasharray="0.1 13"',
  )
  .replaceAll("stopColor={`var(--horizon-${layer})`}", "stopColor={colors[layer]}")
  .replace(/"var\(--horizon-(\w+)\)"/g, "{colors.$1}")
  .replaceAll('"var(--primary)"', '{light?"#2166a6":"#badcff"}')
  .replaceAll('x2="0" y2="1"', 'x2="0%" y2="100%"')
  .replaceAll("<stop stopColor", '<stop offset="0" stopColor')
  .replace(
    /<(\/?)(defs|radialGradient|linearGradient|stop|path|circle|ellipse|g)\b/g,
    (_, slash, tag) => "<" + slash + tag[0].toUpperCase() + tag.slice(1),
  );
sources.push([
  "WorkScenes.tsx",
  `import React,{useId} from "react";
import Svg,{G,Path,Defs,RadialGradient,LinearGradient,Stop,Circle,Ellipse} from "react-native-svg";
import {morning,night} from "./palette";
const day:Record<string,string>={...Object.fromEntries(Object.entries(morning).filter(([,v])=>typeof v==="string")) as Record<string,string>,lit:"#8fb0df",shade:"#6789bf",snow:"#d3e2f6",lamp:"#ffb454",beacon:"#ff5a4f"};
const nightfall:Record<string,string>={...Object.fromEntries(Object.entries(night).filter(([,v])=>typeof v==="string")) as Record<string,string>,lit:"#35587e",shade:"#1b3450",snow:"#9fc0e0",lamp:"#ffd27d",beacon:"#ff5a4f"};
` + scenes,
]);
// Produce the same canonical bytes both during generation and lint. The Expo
// dev dependency is pinned to the web formatter's version.
async function sync() {
  const write = process.argv.includes("--write");
  let stale = false;
  for (const [file, raw] of sources) {
    if (/\b(?:neonhain|city-drive)\b/i.test(raw)) throw Error("Excluded content in " + file);
    const target = path.join(__dirname, file);
    const config = await prettier.resolveConfig(target);
    const source = await prettier.format(raw, { ...config, filepath: target });
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === source) continue;
    stale = true;
    console.log((write ? "Sync " : "Check ") + file);
    if (write) fs.writeFileSync(target, source);
  }
  if (stale && !write) process.exitCode = 1;
  else console.log("Shared web modules checked");
}
sync().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
