import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import "@/alo-football-stats.css";
import { useEffect, useRef, useState } from "react";
import type { FootballMatch } from "@/lib/football";
import {
  loadSportsDbMatchStats,
  scoreboardStatistics,
  groupFootballMatchStatistics,
  statisticHomeShare,
  type FootballMatchStatistic,
  type MatchStatisticsSnapshot,
} from "@/lib/football-match-statistics";

const decimal = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const value = (number: number, unit: string) => `${decimal.format(number)}${unit ? " %" : ""}`;

function StatisticRing({
  stat,
  home,
  away,
}: {
  stat: FootballMatchStatistic;
  home: string;
  away: string;
}) {
  const share = statisticHomeShare(stat);
  return (
    <li className="alo-stat-ring">
      <h4>{stat.label}</h4>
      <svg viewBox="0 0 42 42" aria-hidden="true" focusable="false">
        <circle
          className={share === null ? "alo-stat-ring-empty" : "alo-stat-ring-away"}
          cx="21"
          cy="21"
          r="16"
          pathLength="100"
        />
        {share !== null && share > 0 && (
          <circle
            className="alo-stat-ring-home"
            cx="21"
            cy="21"
            r="16"
            pathLength="100"
            strokeDasharray={`${share} 100`}
          />
        )}
      </svg>
      <dl>
        <div>
          <dt aria-label={home}>Heim</dt>
          <dd>{value(stat.home, stat.unit)}</dd>
        </div>
        <div>
          <dt aria-label={away}>Gast</dt>
          <dd>{value(stat.away, stat.unit)}</dd>
        </div>
      </dl>
      {share === null && <small>Kein Anteil (beide 0)</small>}
    </li>
  );
}

function RingList({
  stats,
  match,
  label,
}: {
  stats: FootballMatchStatistic[];
  match: FootballMatch;
  label: string;
}) {
  return (
    <ul className="alo-stat-grid" aria-label={label}>
      {stats.map((stat) => (
        <StatisticRing key={stat.key} stat={stat} home={match.home} away={match.away} />
      ))}
    </ul>
  );
}

function ExtraStats({
  title,
  stats,
  match,
}: {
  title: string;
  stats: FootballMatchStatistic[];
  match: FootballMatch;
}) {
  if (stats.length === 0) return null;
  return (
    <details className="alo-match-stat-group">
      <AloDisclosureSummary title={title} meta={stats.length} />
      <RingList stats={stats} match={match} label={title} />
    </details>
  );
}

export function FootballMatchStats({
  match,
  onLoaded,
}: {
  match: FootballMatch;
  onLoaded?: (snapshot: MatchStatisticsSnapshot) => void;
}) {
  // A new event must never inherit additional statistics or pending requests.
  const key = JSON.stringify([
    match.id,
    match.sportsDbEventId,
    match.home,
    match.away,
    match.finished,
  ]);
  return <MatchStatsPanel key={key} match={match} onLoaded={onLoaded} />;
}

function MatchStatsPanel({
  match,
  onLoaded,
}: {
  match: FootballMatch;
  onLoaded?: (snapshot: MatchStatisticsSnapshot) => void;
}) {
  const [results, setResults] = useState<FootballMatchStatistic[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [confirmedAt, setConfirmedAt] = useState<number | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const fetchStats = async () => {
    if (!match.sportsDbEventId || !match.finished || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState("loading");
    try {
      const loaded = await loadSportsDbMatchStats(match.sportsDbEventId, controller.signal);
      if (controller.signal.aborted) return;
      setResults(loaded);
      const timestamp = Date.now();
      setConfirmedAt(timestamp);
      onLoaded?.({
        source: "TheSportsDB",
        eventId: match.sportsDbEventId,
        confirmedAt: timestamp,
        stats: loaded,
      });
      setState("ready");
    } catch {
      if (!controller.signal.aborted) setState("error");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  };
  const basics = scoreboardStatistics(match);
  const groups = groupFootballMatchStatistics(results);
  const canLoad = Boolean(match.sportsDbEventId && match.finished);
  return (
    <details
      className="alo-match-statistics"
      onToggle={(event) => {
        if (
          event.target === event.currentTarget &&
          event.currentTarget.open &&
          canLoad &&
          state === "idle"
        )
          void fetchStats();
      }}
    >
      <AloDisclosureSummary title="Spielstatistiken" />
      <div className="alo-match-stats-panel">
        {(basics.length > 0 || results.length > 0) && (
          <div className="alo-stat-teams">
            <p>
              <span className="alo-stat-swatch-home" aria-hidden="true" /> Heim: {match.home}
            </p>
            <p>
              <span className="alo-stat-swatch-away" aria-hidden="true" /> Auswärts: {match.away}
            </p>
            <small>Ringe vergleichen die gemeldeten Werte; Zahlen zeigen die Originalwerte.</small>
          </div>
        )}
        {basics.length > 0 && (
          <>
            <h3>Spielstand</h3>
            <RingList stats={basics} match={match} label="Spielstand" />
          </>
        )}
        {groups.primary.length > 0 && (
          <>
            <h3>Spiel im Vergleich</h3>
            <RingList stats={groups.primary} match={match} label="Ballbesitz und Schüsse" />
          </>
        )}
        <ExtraStats title="Spielgeschehen" stats={groups.play} match={match} />
        <ExtraStats title="Karten" stats={groups.discipline} match={match} />
        <ExtraStats title="Torwart" stats={groups.goalkeeper} match={match} />
        {canLoad && (state === "loading" || state === "idle") && (
          <p role="status">Spielstatistiken werden geladen …</p>
        )}
        {state === "error" && (
          <div>
            <p role="status">Zusätzliche Spielstatistiken konnten nicht geladen werden.</p>
            <button type="button" onClick={fetchStats}>
              Erneut versuchen
            </button>
          </div>
        )}
        {(!canLoad || state === "ready") && !results.some((stat) => stat.key === "possession") && (
          <p>
            {!match.finished
              ? "Zu diesem Spiel liegen noch keine bestätigten Statistiken vor."
              : "Die Quelle meldet für diese Begegnung keinen Ballbesitz."}
          </p>
        )}
        {confirmedAt !== null && (
          <p>
            Quelle für weitere Spielstatistiken: TheSportsDB · Abruf:{" "}
            {new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(
              new Date(confirmedAt),
            )}
          </p>
        )}
      </div>
    </details>
  );
}
