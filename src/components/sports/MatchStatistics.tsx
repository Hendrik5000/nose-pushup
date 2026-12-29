import { LoadPlace } from "@/components/alo/LoadProblem";
import { useCallback, useEffect, useState } from "react";
import type { FootballMatch } from "@/lib/football";
import {
  loadSportsDbMatchStats,
  scoreboardStatistics,
  statisticHomeShare,
  type FootballMatchStatistic,
  type MatchStatisticsSnapshot,
} from "@/lib/football-match-statistics";

const decimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const value = (stat: FootballMatchStatistic, side: "home" | "away") =>
  `${decimal.format(stat[side])}${stat.unit ? " %" : ""}`;

/** Zwei Werte links und rechts; der höhere ist hervorgehoben, wertet aber nicht. */
function StatisticRow({ stat }: { stat: FootballMatchStatistic }) {
  const lead = stat.home === stat.away ? null : stat.home > stat.away ? "home" : "away";
  return (
    <li>
      <span data-side="home" data-lead={lead === "home" || undefined}>
        {value(stat, "home")}
      </span>
      <span>{stat.label}</span>
      <span data-side="away" data-lead={lead === "away" || undefined}>
        {value(stat, "away")}
      </span>
    </li>
  );
}

export function MatchStatistics({
  match,
  snapshot,
  onLoaded,
}: {
  match: FootballMatch;
  /** Schon geladene Werte dieses Spiels, damit ein Reiterwechsel nicht neu abfragt. */
  snapshot?: MatchStatisticsSnapshot;
  onLoaded: (snapshot: MatchStatisticsSnapshot) => void;
}) {
  const eventId = match.finished ? match.sportsDbEventId : undefined;
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    (signal?: AbortSignal) => {
      if (!eventId) return;
      setFailed(false);
      loadSportsDbMatchStats(eventId, signal).then(
        (stats) => {
          if (!signal?.aborted)
            onLoaded({ source: "TheSportsDB", eventId, confirmedAt: Date.now(), stats });
        },
        () => {
          if (!signal?.aborted) setFailed(true);
        },
      );
    },
    [eventId, onLoaded],
  );
  const loaded = snapshot && snapshot.eventId === eventId ? snapshot : undefined;
  const wanted = Boolean(eventId && !loaded);
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [wanted, load]);

  const possession = loaded?.stats.find((stat) => stat.key === "possession");
  const share = possession && statisticHomeShare(possession);
  const rows = [
    ...(loaded?.stats.filter((stat) => stat !== possession) ?? []),
    ...scoreboardStatistics(match),
  ];
  return (
    <section className="alo-sports-card alo-sports-statistics" aria-label="Spielstatistiken">
      {possession && typeof share === "number" && (
        <div className="alo-sports-possession">
          <h3>{possession.label}</h3>
          <div style={{ gridTemplateColumns: `${share}fr ${100 - share}fr` }}>
            <span data-side="home">
              <span className="sr-only">{match.home}: </span>
              {value(possession, "home")}
            </span>
            <span data-side="away">
              <span className="sr-only">{match.away}: </span>
              {value(possession, "away")}
            </span>
          </div>
        </div>
      )}
      {rows.length > 0 && (
        <ul aria-label={`${match.home} links, ${match.away} rechts`}>
          {rows.map((stat) => (
            <StatisticRow key={stat.key} stat={stat} />
          ))}
        </ul>
      )}
      {failed ? (
        <div className="alo-sports-note">
          <p role="alert">Weitere Spielstatistiken lassen sich gerade nicht laden.</p>
          <button type="button" className="alo-sports-button" onClick={() => load()}>
            Erneut versuchen
          </button>
        </div>
      ) : wanted ? (
        <LoadPlace shape="values">Spielstatistiken werden geladen …</LoadPlace>
      ) : (
        !loaded?.stats.length && (
          <p className="alo-sports-note">
            {match.finished
              ? "Ballbesitz, Schüsse und Karten meldet die Quelle für dieses Spiel nicht."
              : "Zu diesem Spiel liegen noch keine bestätigten Statistiken vor."}
          </p>
        )
      )}
      {loaded && (
        <p className="alo-sports-note">
          Quelle: TheSportsDB ·{" "}
          {new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(
            loaded.confirmedAt,
          )}
        </p>
      )}
    </section>
  );
}
