import { ALO_APP_REGISTRY } from "./app-registry";
export const clubApps = ALO_APP_REGISTRY.filter((app) =>
  [
    "sports",
    "football",
    "training",
    "run",
    "exercises",
    "programs",
    "calisthenics",
    "alarm",
    "marketplace",
    "tools",
  ].includes(app.id),
);
export const clubApp = (id: unknown) => clubApps.find((app) => app.id === id);
import { ALO_GAMES } from "./games-catalog";

/** Existing club_posts only accepts member-authored text of at most 280 characters. */
export const CLUB_PLAN_PREFIX = "ALO-PLAN/1 ";
export const CLUB_PLAN_LOAD_LIMIT = 200;
export type ClubPlan =
  | {
      type: "calendar";
      title: string;
      at: string;
      category: "meeting" | "training" | "game";
      gameId?: string;
      replaces?: string;
    }
  | { type: "challenge"; title: string; until: string }
  | { type: "participation"; planId: string; state: "accepted" | "done" | "withdrawn" }
  | {
      type: "collection";
      title: string;
      contentKind: "link" | "note" | "game" | "app";
      value: string;
    };
export type ClubPlanRow = {
  id: string;
  user_id: string;
  kind: string;
  body: string;
  created_at: string;
};
type Entry = { row: ClubPlanRow; plan: ClubPlan };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDate = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString() === v;
const validTitle = (v: unknown): v is string =>
  typeof v === "string" && v.trim() === v && !!v && Array.from(v).length <= 100;
/** "Sa., 2. Januar um 07:00" */
export const clubWhen = (value: string | number) =>
  new Date(value).toLocaleString("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
export const clubGame = (id: unknown) => ALO_GAMES.find((g) => g.game === id);
export function safeClubLink(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 200 || /\s/.test(v)) return false;
  try {
    const url = new URL(v);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function parseClubPlan(body: string): ClubPlan | null {
  if (!body.startsWith(CLUB_PLAN_PREFIX) || Array.from(body).length > 280) return null;
  try {
    const raw: unknown = JSON.parse(body.slice(CLUB_PLAN_PREFIX.length));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;
    if (
      p.type === "calendar" &&
      validTitle(p.title) &&
      isDate(p.at) &&
      (p.replaces === undefined || (typeof p.replaces === "string" && uuid.test(p.replaces))) &&
      (p.category === "meeting" ||
        p.category === "training" ||
        (p.category === "game" && clubGame(p.gameId)))
    ) {
      return {
        type: p.type,
        title: p.title,
        at: p.at,
        ...(p.replaces ? { replaces: p.replaces } : {}),
        category: p.category,
        ...(p.category === "game" ? { gameId: String(p.gameId) } : {}),
      };
    }
    if (p.type === "challenge" && validTitle(p.title) && isDate(p.until))
      return { type: p.type, title: p.title, until: p.until };
    if (
      p.type === "participation" &&
      typeof p.planId === "string" &&
      uuid.test(p.planId) &&
      (p.state === "accepted" || p.state === "done" || p.state === "withdrawn")
    )
      return { type: p.type, planId: p.planId, state: p.state };
    if (
      p.type === "collection" &&
      validTitle(p.title) &&
      typeof p.value === "string" &&
      ((p.contentKind === "link" && safeClubLink(p.value)) ||
        (p.contentKind === "note" && !!p.value.trim() && p.value.length <= 180) ||
        (p.contentKind === "app" && clubApp(p.value)) ||
        (p.contentKind === "game" && clubGame(p.value)))
    )
      return { type: p.type, title: p.title, contentKind: p.contentKind, value: p.value };
    return null;
  } catch {
    return null;
  }
}
export function encodeClubPlan(plan: ClubPlan): string | null {
  const body = CLUB_PLAN_PREFIX + JSON.stringify(plan);
  return parseClubPlan(body) ? body : null;
}
export function clubPlanEntries(rows: ClubPlanRow[]): Entry[] {
  const entries = rows.flatMap((row) => {
    const plan =
      row.kind === "text" &&
      uuid.test(row.id) &&
      uuid.test(row.user_id) &&
      Number.isFinite(Date.parse(row.created_at))
        ? parseClubPlan(row.body)
        : null;
    return plan ? [{ row, plan }] : [];
  });
  // An amendment can only supersede an earlier calendar item by the same author.
  const replaced = new Set<string>();
  for (const { row, plan } of entries) {
    if (plan.type !== "calendar" || !plan.replaces) continue;
    const previous = entries.find((e) => e.row.id === plan.replaces);
    if (
      previous?.plan.type === "calendar" &&
      previous.row.user_id === row.user_id &&
      Date.parse(previous.row.created_at) < Date.parse(row.created_at)
    )
      replaced.add(previous.row.id);
  }
  return entries.filter((e) => !replaced.has(e.row.id));
}
/** Progress is voluntary self-report only, never evidence for XP or rank. */
export function clubChallengeRoster(entries: Entry[], challengeId: string) {
  const challenge = entries.find((e) => e.row.id === challengeId && e.plan.type === "challenge");
  const states = new Map<string, "accepted" | "done">();
  if (!challenge || challenge.plan.type !== "challenge") return states;
  const from = Date.parse(challenge.row.created_at),
    until = Date.parse(challenge.plan.until);
  const events = entries
    .filter((e) => e.plan.type === "participation" && e.plan.planId === challengeId)
    .filter((e) => Date.parse(e.row.created_at) >= from && Date.parse(e.row.created_at) <= until)
    .sort(
      (a, b) =>
        Date.parse(a.row.created_at) - Date.parse(b.row.created_at) ||
        a.row.id.localeCompare(b.row.id),
    );
  for (const { row, plan } of events) {
    if (plan.type !== "participation") continue;
    if (plan.state === "accepted") states.set(row.user_id, "accepted");
    if (plan.state === "done" && states.has(row.user_id)) states.set(row.user_id, "done");
    if (plan.state === "withdrawn") states.delete(row.user_id);
  }
  return states;
}
