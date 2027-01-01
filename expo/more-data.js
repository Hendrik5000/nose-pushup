import { fetchSports } from "./sports-fetch";
import {
  footballApiUrl,
  footballCompetitionMatchPath,
  footballCompetitionTablePath,
  parseFootballTable,
  parseFootballMatches,
  nationalApiUrl,
  sportsDbLeagueEventsPath,
  sportsDbLeagueResultsPath,
  sportsDbTablePath,
  sportsDbSeason,
  parseNationalEvents,
  parseSportsDbTable,
} from "./football";
async function rows(request) {
  const { data, error } = await request;
  if (error) throw error;
  return data || [];
}
export async function readSport(db, page, uid) {
  if (page === "Laufen")
    return rows(
      db
        .from("runs")
        .select("id,distance_m,duration_ms,calories,created_at")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(100),
    );
  if (page === "Calisthenics")
    return rows(db.from("profiles").select("personal_bests").eq("id", uid).limit(1));
  if (page === "Battle-Liga")
    return rows(
      db
        .from("public_profiles")
        .select("id,display_name,battle_rating,battle_wins,battle_losses")
        .order("battle_rating", { ascending: false, nullsFirst: false })
        .limit(50),
    );
  if (page === "Wettkampf") {
    const battles = await rows(
      db
        .from("battles")
        .select("id,host_id,guest_id,status,host_count,guest_count,is_bot,winner_id,created_at")
        .or("host_id.eq." + uid + ",guest_id.eq." + uid)
        .in("status", ["finished", "active"])
        .order("created_at", { ascending: false })
        .limit(50),
    );
    const other = (b) => (b.host_id === uid ? b.guest_id : b.host_id);
    const ids = [
      ...new Set(
        battles
          .filter((b) => !b.is_bot)
          .map(other)
          .filter(Boolean),
      ),
    ];
    const names = ids.length
      ? await rows(db.from("public_profiles").select("id,display_name").in("id", ids))
      : [];
    return battles.map((b) => ({
      ...b,
      name: b.is_bot ? "Bot" : names.find((p) => p.id === other(b))?.display_name || "Gegner",
    }));
  }
  if (page === "Saison") {
    const today = new Date().toISOString().slice(0, 10);
    const seasons = await rows(
      db
        .from("seasons")
        .select("id,name,starts_on,ends_on")
        .eq("active", true)
        .lte("starts_on", today)
        .gte("ends_on", today)
        .order("starts_on", { ascending: false })
        .limit(1),
    );
    const points = await rows(
      db
        .from("season_scores")
        .select("points,league,season_id,seasons!inner(name,ends_on)")
        .eq("user_id", uid)
        .order("updated_at", { ascending: false })
        .limit(50),
    );
    return [
      ...seasons.map((s) => ({
        ...s,
        score: points.find((p) => p.season_id === s.id),
        current: true,
      })),
      ...points
        .filter((p) => p.seasons?.ends_on < today)
        .map((p) => ({ id: p.season_id, ...p.seasons, score: p })),
    ];
  }
  return [];
}
export async function fixtures(competition, table, signal) {
  const sports = competition.source === "TheSportsDB";
  const requests = sports
    ? (table
        ? [sportsDbTablePath(competition.sportsDbId, sportsDbSeason())]
        : [
            sportsDbLeagueEventsPath(competition.sportsDbId),
            sportsDbLeagueResultsPath(competition.sportsDbId),
          ]
      ).map(nationalApiUrl)
    : competition.datasets.map((d) =>
        footballApiUrl(
          (table ? footballCompetitionTablePath : footballCompetitionMatchPath)(
            d.shortcut,
            d.season,
          ),
        ),
      );
  const parse = sports
    ? table
      ? parseSportsDbTable
      : parseNationalEvents
    : table
      ? parseFootballTable
      : parseFootballMatches;
  const all = (
    await Promise.all(
      requests.map(async (url) => {
        const response = await fetchSports(url, { signal, credentials: "omit" });
        if (!response.ok) throw Error();
        return parse(await response.json());
      }),
    )
  ).flat();
  if (table) return all;
  return [...new Map(all.map((m) => [m.id, m])).values()].sort(
    (a, b) =>
      Math.abs(Date.parse(a.kickOffUtc) - Date.now()) -
      Math.abs(Date.parse(b.kickOffUtc) - Date.now()),
  );
}
