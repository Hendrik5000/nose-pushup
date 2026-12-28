import { GTA6_GOAL_COUNT, GTA6_GOALS, type Gta6Goal } from "./gta6-completion";
import type { Gta6Progress } from "./gta6-progress";
import {
  GTA6_CHAPTERS,
  GTA6_MISSABLES,
  GTA6_NO_RETURN,
  GTA6_STORY,
  GTA6_STORY_TOTAL,
  type Gta6StoryMission,
  type Gta6StoryWho,
} from "./gta6-story";
import { GTA6_TROPHIES, type Gta6Trophy } from "./gta6-trophies";
import { GTA6_VEHICLE_MODELS } from "./gta6-vehicles";

/** Was jemand auf den echten Spiellisten abgehakt hat. Liegt mit im Spielstand. */
export type Gta6Guide = {
  /** Erledigte Hauptmissionen und verpassbare Aufträge. */
  missions: string[];
  trophies: string[];
  /** Zählerstände der 100-%-Liste. */
  counts: Record<string, number>;
  /** Entdeckte Fahrzeugmodelle. */
  vehicles: string[];
  /** true: alle Missionsnamen zeigen, auch die, die noch kommen. */
  spoilers: boolean;
};

const missionIds = new Set([...GTA6_STORY, ...GTA6_MISSABLES].map(({ id }) => id));
const trophyIds = new Set(GTA6_TROPHIES.map(({ id }) => id));
const vehicleNames = new Set(GTA6_VEHICLE_MODELS);
const goalById = new Map(GTA6_GOALS.map((goal) => [goal.id, goal]));

export function createGta6Guide(): Gta6Guide {
  return { missions: [], trophies: [], counts: {}, vehicles: [], spoilers: false };
}

function known(value: unknown, allowed: ReadonlySet<string>): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => allowed.has(entry as string)))];
}

/** Behält nur bekannte Einträge, damit alte oder kaputte Spielstände nie stören. */
export function normalizeGta6Guide(raw: unknown): Gta6Guide {
  if (typeof raw !== "object" || raw === null) return createGta6Guide();
  const entry = raw as Record<string, unknown>;
  const counts: Record<string, number> = {};
  const saved = typeof entry.counts === "object" && entry.counts !== null ? entry.counts : {};
  for (const goal of GTA6_GOALS) {
    const value = cleanCount(goal, (saved as Record<string, unknown>)[goal.id]);
    if (value > 0) counts[goal.id] = value;
  }
  return {
    missions: known(entry.missions, missionIds),
    trophies: known(entry.trophies, trophyIds),
    counts,
    vehicles: known(entry.vehicles, vehicleNames),
    spoilers: entry.spoilers === true,
  };
}

export function gta6GoalMax(goal: Gta6Goal) {
  return goal.money ? 99_999_999 : (goal.total ?? goal.target);
}

function cleanCount(goal: Gta6Goal, value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(gta6GoalMax(goal), Math.max(0, Math.round(value)));
}

const list = new Intl.NumberFormat("de-DE");
export function formatGta6Count(goal: Gta6Goal, value: number) {
  return goal.money ? `${list.format(value)} $` : list.format(value);
}

// ---------- Story ----------

export function gta6StoryDone(progress: Gta6Progress) {
  const done = new Set(progress.guide.missions);
  return GTA6_STORY.filter(({ id }) => done.has(id)).length;
}

export const whoLabel = (who: Gta6StoryWho) => (who === "Beide" ? "Jason und Lucia" : who);

/** Die erste Hauptmission, die noch offen ist. */
export function nextGta6Mission(progress: Gta6Progress): Gta6StoryMission | null {
  const done = new Set(progress.guide.missions);
  return GTA6_STORY.find(({ id }) => !done.has(id)) ?? null;
}

export function currentGta6Chapter(progress: Gta6Progress) {
  const next = nextGta6Mission(progress);
  return GTA6_CHAPTERS[(next?.chapter ?? GTA6_CHAPTERS.length) - 1];
}

/** Namen bleiben verdeckt, bis man höchstens noch eine Mission davor steht. */
export function isGta6MissionVisible(progress: Gta6Progress, mission: Gta6StoryMission) {
  if (progress.guide.spoilers || progress.guide.missions.includes(mission.id)) return true;
  const next = nextGta6Mission(progress);
  return next !== null && GTA6_STORY.indexOf(mission) <= GTA6_STORY.indexOf(next) + 1;
}

export type Gta6StoryWarning = { title: string; detail: string };

/** Hinweise passend zur Stelle in der Geschichte, ohne spätere Namen zu verraten. */
export function gta6StoryWarnings(progress: Gta6Progress): Gta6StoryWarning[] {
  const next = nextGta6Mission(progress);
  if (!next) return [];
  const done = new Set(progress.guide.missions);
  const warnings: Gta6StoryWarning[] = [];
  const position = GTA6_STORY.indexOf(next);
  for (const mission of GTA6_STORY.slice(position, position + 2)) {
    if (GTA6_NO_RETURN[mission.id])
      warnings.push({
        title: `Kein Zurück nach „${mission.title}“`,
        detail: GTA6_NO_RETURN[mission.id],
      });
  }
  for (const entry of GTA6_MISSABLES) {
    if (entry.chapter === next.chapter && !done.has(entry.id))
      warnings.push({ title: `„${entry.title}“ nicht verpassen`, detail: entry.hint });
  }
  return warnings;
}

function syncStoryPercent(progress: Gta6Progress) {
  progress.storyPercent = Math.floor((gta6StoryDone(progress) / GTA6_STORY_TOTAL) * 100);
}

function toggle(entries: string[], id: string) {
  return entries.includes(id) ? entries.filter((entry) => entry !== id) : [...entries, id];
}

const stamp = (progress: Gta6Progress, now = new Date().toISOString()) => {
  progress.updatedAt = now;
  return progress;
};

export function toggleGta6StoryMission(progress: Gta6Progress, id: string, now?: string) {
  if (!missionIds.has(id)) return progress;
  progress.guide.missions = toggle(progress.guide.missions, id);
  syncStoryPercent(progress);
  return stamp(progress, now);
}

/** „Ich bin hier“: alles davor ist erledigt, diese Mission und alles danach ist offen. */
export function setGta6StoryPosition(progress: Gta6Progress, id: string, now?: string) {
  const position = GTA6_STORY.findIndex((mission) => mission.id === id);
  if (position < 0) return progress;
  const extras = progress.guide.missions.filter((entry) =>
    GTA6_MISSABLES.some((missable) => missable.id === entry),
  );
  progress.guide.missions = [...GTA6_STORY.slice(0, position).map((entry) => entry.id), ...extras];
  syncStoryPercent(progress);
  return stamp(progress, now);
}

// ---------- 100-%-Liste ----------

export function gta6GoalValue(progress: Gta6Progress, goal: Gta6Goal) {
  const saved = progress.guide.counts[goal.id] ?? 0;
  return goal.id === "vehicles" ? Math.max(saved, progress.guide.vehicles.length) : saved;
}

export function setGta6Goal(progress: Gta6Progress, id: string, value: number, now?: string) {
  const goal = goalById.get(id);
  if (!goal) return progress;
  const next = cleanCount(goal, value);
  if (next > 0) progress.guide.counts[id] = next;
  else delete progress.guide.counts[id];
  return stamp(progress, now);
}

export function gta6GoalsDone(progress: Gta6Progress) {
  const counted = GTA6_GOALS.filter((goal) => gta6GoalValue(progress, goal) >= goal.target).length;
  return counted + (gta6StoryDone(progress) === GTA6_STORY_TOTAL ? 1 : 0);
}

/** Angefangene Punkte, denen am wenigsten fehlt. */
export function nearlyDoneGta6Goals(progress: Gta6Progress, limit = 3) {
  return GTA6_GOALS.map((goal) => ({ goal, value: gta6GoalValue(progress, goal) }))
    .filter(({ goal, value }) => value > 0 && value < goal.target)
    .sort((a, b) => b.value / b.goal.target - a.value / a.goal.target)
    .slice(0, limit);
}

/** Womit man eine Zahl sinnvoll weiterzählt: Geld in Schritten, alles andere einzeln. */
export function gta6GoalStep(goal: Gta6Goal) {
  return goal.money ? 5_000 : 1;
}

// ---------- Trophäen ----------

/** „derived“: folgt schon aus Story oder Zählern und muss nicht abgehakt werden. */
export function gta6TrophyState(
  progress: Gta6Progress,
  trophy: Gta6Trophy,
): "open" | "done" | "derived" {
  if (trophy.mission && progress.guide.missions.includes(trophy.mission)) return "derived";
  if (trophy.goal) {
    const goal = goalById.get(trophy.goal[0]);
    if (goal && gta6GoalValue(progress, goal) >= trophy.goal[1]) return "derived";
  }
  if (trophy.id === "a-long-road" && gta6GoalsDone(progress) === GTA6_GOAL_COUNT) return "derived";
  return progress.guide.trophies.includes(trophy.id) ? "done" : "open";
}

export function gta6TrophiesDone(progress: Gta6Progress) {
  return GTA6_TROPHIES.filter((trophy) => gta6TrophyState(progress, trophy) !== "open").length;
}

export function toggleGta6Trophy(progress: Gta6Progress, id: string, now?: string) {
  if (!trophyIds.has(id)) return progress;
  progress.guide.trophies = toggle(progress.guide.trophies, id);
  return stamp(progress, now);
}

// ---------- Fahrzeuge ----------

export function toggleGta6SpottedVehicle(progress: Gta6Progress, name: string, now?: string) {
  if (!vehicleNames.has(name)) return progress;
  progress.guide.vehicles = toggle(progress.guide.vehicles, name);
  return stamp(progress, now);
}

export function setGta6Spoilers(progress: Gta6Progress, show: boolean, now?: string) {
  progress.guide.spoilers = show;
  return stamp(progress, now);
}
