/** Public TheSportsDB v1 endpoints used by Alo, never an arbitrary URL or a paid key. */
import { nationalApiUrl } from "./football";

export const SPORTS_DB_BASE = nationalApiUrl("").slice(0, -1);
const LEAGUE_IDS = new Set(["4328", "4335", "4332", "4334"]);
export const SPORTS_DB_TEAM_LEAGUES: Readonly<Record<string, string>> = Object.freeze({
  bl1: "German Bundesliga",
  bl2: "German 2. Bundesliga",
  dfb: "DFB-Pokal",
  pl: "English Premier League",
  ucl: "UEFA Champions League",
  uel: "UEFA Europa League",
  laliga: "Spanish La Liga",
  seriea: "Italian Serie A",
  ligue1: "French Ligue 1",
});

type Collection = "events" | "teams" | "table" | "eventstats";
export type SportsDbRequest = { path: string; collection: Collection };
const eventId = (raw: string | null): raw is string => !!raw && /^[1-9]\d{0,14}$/.test(raw);
const leagueId = (raw: string | null): raw is string => !!raw && LEAGUE_IDS.has(raw);
const season = (raw: string | null): raw is string => {
  if (!raw || !/^(?:19|20)\d{2}-(?:19|20|21)\d{2}$/.test(raw)) return false;
  const [first, second] = raw.split("-").map(Number);
  return second === first + 1;
};

/** Canonicalize only the narrow allowlist, including every query key and value. */
export function sportsDbRequest(raw: unknown): SportsDbRequest | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  const match = /^([a-z_]+\.php)\?([^#]+)$/.exec(raw);
  if (!match) return null;
  const [, endpoint, query] = match;
  const params = new URLSearchParams(query);
  const exact = (keys: string[]) =>
    [...params.keys()].length === keys.length && keys.every((key) => params.has(key));
  const result = (query: string, collection: Collection) => ({
    path: endpoint + "?" + query,
    collection,
  });
  const id = params.get("id");
  switch (endpoint) {
    case "eventsnextleague.php":
    case "eventspastleague.php":
      return exact(["id"]) && leagueId(id) ? result("id=" + id, "events") : null;
    case "lookupevent.php":
    case "lookupeventstats.php":
      return exact(["id"]) && eventId(id)
        ? result("id=" + id, endpoint === "lookupevent.php" ? "events" : "eventstats")
        : null;
    case "lookuptable.php": {
      const league = params.get("l");
      const year = params.get("s");
      return exact(["l", "s"]) && leagueId(league) && season(year)
        ? result("l=" + league + "&s=" + year, "table")
        : null;
    }
    case "search_all_teams.php": {
      const league = params.get("l");
      return exact(["l"]) && league && Object.values(SPORTS_DB_TEAM_LEAGUES).includes(league)
        ? result("l=" + encodeURIComponent(league), "teams")
        : null;
    }
    default:
      return null;
  }
}

/** Return only the provider collection, never its errors or arbitrary unrelated fields. */
export function sportsDbCollection(value: unknown, key: Collection) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.hasOwn(value, key))
    return null;
  const entries = (value as Record<string, unknown>)[key];
  return entries === null || Array.isArray(entries) ? { [key]: entries } : null;
}
