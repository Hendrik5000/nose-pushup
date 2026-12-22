import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import "@/alo-football-stats.css";
import { useState } from "react";
import type { FootballMatch } from "@/lib/football";
import {
  loadSportsDbMatchStats,
  scoreboardStatistics,
  type FootballMatchStatistic,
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
  const total = stat.home + stat.away;
  const share = total > 0 ? (stat.home / total) * 100 : 0;
  return (
    <li className="alo-stat-ring">
      <h4>{stat.label}</h4>
      <svg viewBox="0 0 42 42" aria-hidden="true" focusable="false">
        <circle
          className={total > 0 ? "alo-stat-ring-away" : "alo-stat-ring-empty"}
          cx="21"
          cy="21"
          r="16"
          pathLength="100"
        />
        {share > 0 && (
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
          <dt>{home}</dt>
          <dd>{value(stat.home, stat.unit)}</dd>
        </div>
        <div>
          <dt>{away}</dt>
          <dd>{value(stat.away, stat.unit)}</dd>
        </div>
      </dl>
    </li>
  );
}

export function FootballMatchStats({ match }: { match: FootballMatch }) {
  const [results, setResults] = useState<FootballMatchStatistic[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const fetchStats = async () => {
    if (!match.sportsDbEventId || !match.finished || state === "loading") return;
    setState("loading");
    try {
      setResults(await loadSportsDbMatchStats(match.sportsDbEventId));
      setState("ready");
    } catch {
      setState("error");
    }
  };
  const stats = [...results, ...scoreboardStatistics(match)];
  const canLoad = Boolean(match.sportsDbEventId && match.finished);
  return (
    <details
      className="alo-match-statistics"
      onToggle={(event) => {
        if (event.currentTarget.open && canLoad && state === "idle") void fetchStats();
      }}
    >
      <AloDisclosureSummary title="Spielstatistiken" />
      <div className="alo-match-stats-panel">
        {stats.length > 0 && (
          <ul aria-label="Heim und Auswärts im Vergleich">
            {stats.map((stat) => (
              <StatisticRing key={stat.key} stat={stat} home={match.home} away={match.away} />
            ))}
          </ul>
        )}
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
        {results.length > 0 && <p>Quelle für weitere Spielstatistiken: TheSportsDB.</p>}
      </div>
    </details>
  );
}
