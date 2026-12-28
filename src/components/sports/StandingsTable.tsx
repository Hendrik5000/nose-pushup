import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  footballTableZone,
  footballTableZoneLabel,
  type FootballTableRow,
  type FootballTableZone,
} from "@/lib/football";
import type { SportsCompetition, SportsMatch } from "@/lib/sports-catalog";
import { sportsNextMatch, sportsTeamForm } from "@/lib/sports-days";
import { FavoriteStar, SportsForm, TeamBadge } from "./SportsParts";

const VIEWS = [
  ["short", "Kurz"],
  ["full", "Vollständig"],
  ["form", "Form"],
] as const;

export function StandingsTable({
  competition,
  rows,
  matches,
  favorites,
  onToggleFavorite,
  highlight = [],
}: {
  competition: SportsCompetition;
  rows: readonly FootballTableRow[];
  matches: readonly SportsMatch[];
  favorites: readonly string[];
  onToggleFavorite: (team: string) => void;
  highlight?: readonly string[];
}) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("short");
  // TheSportsDB liefert nur die letzten Spiele der Liga, daraus entsteht keine ehrliche Formkurve.
  const views = VIEWS.filter(([id]) => id !== "form" || competition.source === "OpenLigaDB");
  const zones = [
    ...new Set(rows.map((row) => footballTableZone(competition.id, row.position))),
  ].filter((zone): zone is Exclude<FootballTableZone, null> => zone !== null);

  if (rows.length === 0) return <p className="alo-sports-note">Keine Tabellendaten verfügbar.</p>;
  return (
    <section className="alo-sports-card alo-sports-standings" aria-label="Tabelle">
      <div className="alo-sports-segment" role="group" aria-label="Tabellenansicht">
        {views.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="alo-sports-table-scroll" tabIndex={0} role="region" aria-label="Tabelle">
        <table data-view={view}>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Platz</span>
                <span aria-hidden="true">#</span>
              </th>
              <th scope="col">Team</th>
              {view === "form" ? (
                <>
                  <th scope="col">Letzte Spiele</th>
                  <th scope="col">Nächstes</th>
                </>
              ) : (
                <>
                  <Column short="Sp" long="Spiele" />
                  {view === "full" && (
                    <>
                      <Column short="S" long="Siege" />
                      <Column short="U" long="Unentschieden" />
                      <Column short="N" long="Niederlagen" />
                      <Column short="Tore" long="Tore" />
                    </>
                  )}
                  <Column short="Diff" long="Tordifferenz" />
                  <Column short="Pkt" long="Punkte" />
                </>
              )}
              {view === "short" && (
                <th scope="col">
                  <span className="sr-only">Lieblingsteam</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const difference = row.goals - row.opponentGoals;
              const next = view === "form" ? sportsNextMatch(matches, row.name) : undefined;
              const nextHome = next?.home === row.name;
              return (
                <tr
                  key={row.name}
                  className={cn(highlight.includes(row.name) && "is-marked")}
                  data-zone={footballTableZone(competition.id, row.position) ?? undefined}
                >
                  <td>{row.position}</td>
                  <th scope="row">
                    <span className="alo-sports-table-team">
                      <TeamBadge team={row.name} icon={row.icon} />
                      <span title={row.name}>{row.short ?? row.name}</span>
                    </span>
                  </th>
                  {view === "form" ? (
                    <>
                      <td>
                        <SportsForm entries={sportsTeamForm(matches, row.name)} />
                      </td>
                      <td>
                        {next ? (
                          <span
                            className="alo-sports-table-next"
                            title={nextHome ? next.away : next.home}
                          >
                            <TeamBadge
                              team={nextHome ? next.away : next.home}
                              icon={nextHome ? next.awayIcon : next.homeIcon}
                            />
                            <span className="sr-only">{nextHome ? next.away : next.home}</span>
                          </span>
                        ) : (
                          "–"
                        )}
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{row.matches}</td>
                      {view === "full" && (
                        <>
                          <td>{row.won}</td>
                          <td>{row.draw}</td>
                          <td>{row.lost}</td>
                          <td>
                            {row.goals}:{row.opponentGoals}
                          </td>
                        </>
                      )}
                      <td>{difference > 0 ? `+${difference}` : difference}</td>
                      <td className="alo-sports-points">{row.points}</td>
                    </>
                  )}
                  {view === "short" && (
                    <td>
                      <FavoriteStar
                        team={row.name}
                        favorites={favorites}
                        onToggle={onToggleFavorite}
                      />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {zones.length > 0 && (
        <ul className="alo-sports-zones" aria-label="Bedeutung der Farben">
          {zones.map((zone) => (
            <li key={zone} data-zone={zone}>
              {footballTableZoneLabel(zone)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Column({ short, long }: { short: string; long: string }) {
  return (
    <th scope="col">
      <abbr title={long} aria-hidden="true">
        {short}
      </abbr>
      <span className="sr-only">{long}</span>
    </th>
  );
}
