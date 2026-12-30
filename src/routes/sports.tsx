import "@/components/sports/alo-sports.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarDays, Star } from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import {
  CompetitionNav,
  CompetitionMark,
  SportsMatchCard,
  SportsSources,
} from "@/components/sports/SportsParts";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import { useAccountFootballFavorites } from "@/hooks/useAccountFootballFavorites";
import { sportsCompetitions } from "@/lib/sports-catalog";
import {
  isSportsDay,
  matchesOnSportsDay,
  neighbourSportsDays,
  shiftSportsDay,
  sportsDayKey,
  sportsDayLabel,
  sportsMatchState,
  sportsNextMatch,
} from "@/lib/sports-days";
import { loadSportsMatches, useSportsAutoRefresh, useSportsMatches } from "@/lib/sports-store";

export const Route = createFileRoute("/sports")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { tag?: string } => ({
    // Named even when it is no day, or the router would hand on what stands in the address.
    tag: isSportsDay(search.tag) ? search.tag : undefined,
  }),
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "preconnect", href: "https://www.thesportsdb.com" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://www.thesportsdb.com" },
    ],
    meta: [
      { title: "Alo Sports" },
      { name: "description", content: "Fußballspiele, Ergebnisse und Tabellen nach Tag und Liga." },
    ],
  }),
  component: SportsPage,
});

const byKickoff = (a: { kickOffUtc: string | null }, b: { kickOffUtc: string | null }) =>
  (a.kickOffUtc ?? "").localeCompare(b.kickOffUtc ?? "");

function DayBar({
  day,
  today,
  onSelect,
}: {
  day: string;
  today: string;
  onSelect: (day: string) => void;
}) {
  const bar = useRef<HTMLUListElement>(null);
  const inRange = day >= shiftSportsDay(today, -7) && day <= shiftSportsDay(today, 14);
  const first = shiftSportsDay(inRange ? today : day, -7);
  useEffect(() => {
    const row = bar.current;
    const current = row?.querySelector<HTMLElement>("[aria-current]");
    if (!row || !current) return;
    row.scrollLeft +=
      current.getBoundingClientRect().left -
      row.getBoundingClientRect().left -
      (row.clientWidth - current.offsetWidth) / 2;
  }, [day]);
  return (
    <nav className="alo-sports-days" aria-label="Tage">
      <ul ref={bar}>
        {Array.from({ length: 22 }, (_, index) => shiftSportsDay(first, index)).map((entry) => (
          <li key={entry}>
            <button
              type="button"
              aria-current={entry === day ? "date" : undefined}
              onClick={() => onSelect(entry)}
            >
              {sportsDayLabel(entry, today)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SportsPage() {
  const { tag } = Route.useSearch();
  const navigate = useNavigate({ from: "/sports" });
  const today = sportsDayKey(new Date())!;
  const day = tag ?? today;
  const selectDay = (next: string) =>
    void navigate({ search: next === today ? {} : { tag: next }, replace: true });

  const competitions = useMemo(() => sportsCompetitions(), []);
  const ids = competitions.map((competition) => competition.id);
  const plans = useSportsMatches(ids);
  useSportsAutoRefresh(ids);
  const { favorites, favoriteMessage } = useAccountFootballFavorites();
  const [onlyLive, setOnlyLive] = useState(false);

  const all = competitions.flatMap((competition) => plans.get(competition.id)!.value);
  const loading = competitions.filter((entry) => plans.get(entry.id)!.state === "loading");
  const failed = competitions.filter((entry) => {
    const plan = plans.get(entry.id)!;
    return plan.state === "failed" || plan.partial;
  });
  const dayMatches = matchesOnSportsDay(all, day).sort(byKickoff);
  const live = dayMatches.filter((match) => sportsMatchState(match).tone === "live");
  const filtered = onlyLive && live.length > 0;
  const visible = filtered ? live : dayMatches;
  const isFavorite = (match: { home: string; away: string }) =>
    favorites.includes(match.home) || favorites.includes(match.away);
  const favoriteMatches = visible.filter(isFavorite);
  const nextFavorite = favorites
    .flatMap((team) => sportsNextMatch(all, team) ?? [])
    .sort(byKickoff)[0];
  const { before, after } = neighbourSportsDays(all, day);
  const unreachable = failed.length === competitions.length;
  const retry = () => failed.forEach((entry) => void loadSportsMatches(entry.id, true));
  const confirmed = competitions.flatMap((entry) => plans.get(entry.id)!.confirmedAt ?? []);

  return (
    <StandaloneAppShell>
      <main
        data-alo-menu-surface="true"
        aria-labelledby="sports-title"
        className="alo-sports min-h-[100dvh]"
      >
        <AppPageHeader
          titleId="sports-title"
          title="Alo Sports"
          actions={
            <label className="alo-page-header-button alo-sports-calendar">
              <CalendarDays aria-hidden="true" />
              <input
                type="date"
                aria-label="Datum wählen"
                value={day}
                onClick={(event) => event.currentTarget.showPicker?.()}
                onChange={(event) =>
                  isSportsDay(event.target.value) && selectDay(event.target.value)
                }
              />
            </label>
          }
        />
        <div className="alo-sports-columns">
          <CompetitionNav competitions={competitions} title="Ligen" />
          <div className="alo-sports-content">
            <DayBar day={day} today={today} onSelect={selectDay} />
            {favoriteMessage && (
              <p role="status" className="alo-sports-note">
                {favoriteMessage}
              </p>
            )}
            {live.length > 0 && (
              <button
                type="button"
                className="alo-sports-live-filter"
                aria-pressed={filtered}
                onClick={() => setOnlyLive(!onlyLive)}
              >
                Live ({live.length})
              </button>
            )}

            {favorites.length > 0 && (favoriteMatches.length > 0 || nextFavorite) && !filtered && (
              <SportsMatchCard
                mark={<Star className="alo-sports-card-star" aria-hidden="true" />}
                title="Lieblingsteams"
                meta={favoriteMatches.length > 0 ? undefined : "Nächstes Spiel"}
                matches={favoriteMatches.length > 0 ? favoriteMatches : [nextFavorite]}
                day={favoriteMatches.length > 0 ? day : today}
              />
            )}

            {competitions.map((competition) => {
              const matches = visible.filter((match) => match.competitionId === competition.id);
              if (matches.length === 0) return null;
              const round = matches[0].groupOrder > 0 ? matches[0].groupName : "";
              return (
                <SportsMatchCard
                  key={competition.id}
                  mark={<CompetitionMark competition={competition} />}
                  title={competition.name}
                  meta={matches.every((match) => match.groupName === round) ? round : undefined}
                  competitionId={competition.id}
                  matches={matches}
                  day={day}
                />
              );
            })}

            {dayMatches.length === 0 && loading.length === 0 && (
              <div className="alo-sports-empty">
                <h2>
                  {unreachable
                    ? "Die Spielpläne sind gerade nicht erreichbar"
                    : `${sportsDayLabel(day, today, true)} ist kein Spiel angesetzt`}
                </h2>
                {unreachable && (
                  <>
                    <p role="alert">Prüfe deine Verbindung und versuche es noch einmal.</p>
                    <p>
                      <button type="button" className="alo-sports-button" onClick={retry}>
                        Erneut versuchen
                      </button>
                    </p>
                  </>
                )}
                {(before || after) && (
                  <p>
                    {before && (
                      <button
                        type="button"
                        className="alo-sports-button"
                        onClick={() => selectDay(before)}
                      >
                        Davor: {sportsDayLabel(before, today)}
                      </button>
                    )}
                    {after && (
                      <button
                        type="button"
                        className="alo-sports-button"
                        onClick={() => selectDay(after)}
                      >
                        Danach: {sportsDayLabel(after, today)}
                      </button>
                    )}
                  </p>
                )}
              </div>
            )}

            {loading.length > 0 && (
              <div className="alo-sports-loading">
                {dayMatches.length === 0 && (
                  <>
                    <span aria-hidden="true" />
                    <span aria-hidden="true" />
                  </>
                )}
                <p role="status">
                  {competitions.length - loading.length} von {competitions.length} Wettbewerben
                  geladen …
                </p>
              </div>
            )}
            {loading.length === 0 &&
              failed.length > 0 &&
              !(unreachable && dayMatches.length === 0) && (
                <div className="alo-sports-note">
                  <p role="alert">
                    Gerade nicht vollständig erreichbar:{" "}
                    {failed.map((entry) => entry.name).join(", ")}.
                  </p>
                  <button type="button" className="alo-sports-button" onClick={retry}>
                    Erneut versuchen
                  </button>
                </div>
              )}

            {favorites.length === 0 && loading.length === 0 && all.length > 0 && (
              <p className="alo-sports-note">
                Tippe in einer Tabelle auf den Stern, dann stehen die Spiele deiner Lieblingsteams
                hier oben.
              </p>
            )}
            <SportsSources>
              {confirmed.length > 0 && (
                <p>
                  Zuletzt vollständig geladen:{" "}
                  {new Intl.DateTimeFormat("de-DE", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(Math.min(...confirmed))}
                </p>
              )}
            </SportsSources>
          </div>
        </div>
      </main>
    </StandaloneAppShell>
  );
}
