import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Shield, Star } from "lucide-react";
import { footballScoreSummary, formatKickOff } from "@/lib/football";
import { reportBrokenBadge, requestSportsBadge, useSportsBadge } from "@/lib/sports-badges";
import { sportsMatchLink, type SportsCompetition, type SportsMatch } from "@/lib/sports-catalog";
import {
  sportsDayKey,
  sportsDayLabel,
  sportsKickoffTime,
  sportsMatchState,
  type SportsFormEntry,
} from "@/lib/sports-days";

/** Wappen des Vereins; findet sich keines, steht dort ein neutrales Schild. */
export function TeamBadge({
  team,
  icon,
  size = 20,
}: {
  team: string;
  icon?: string | null;
  size?: number;
}) {
  const source = useSportsBadge(team, icon, size);
  const missing = source === null;
  useEffect(() => {
    if (missing) void requestSportsBadge(team);
  }, [missing, team]);
  const box = { width: size, height: size };
  return source ? (
    <img
      key={source}
      src={source}
      alt=""
      style={box}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => reportBrokenBadge(source)}
      className="alo-sports-badge"
    />
  ) : (
    <Shield className="alo-sports-badge" data-empty="" style={box} aria-hidden="true" />
  );
}

export function CompetitionMark({ competition }: { competition: SportsCompetition }) {
  return (
    <span className="alo-sports-mark" aria-hidden="true">
      {competition.monogram}
    </span>
  );
}

export function FavoriteStar({
  team,
  favorites,
  onToggle,
}: {
  team: string;
  favorites: readonly string[];
  onToggle: (team: string) => void;
}) {
  const active = favorites.includes(team);
  return (
    <button
      type="button"
      className="alo-sports-star"
      aria-pressed={active}
      aria-label={
        active ? `${team} aus Lieblingsteams entfernen` : `${team} als Lieblingsteam merken`
      }
      onClick={() => onToggle(team)}
    >
      <Star aria-hidden="true" />
    </button>
  );
}

/** Eine Zeile je Spiel: Status, Heimteam, Zeit oder Ergebnis, Auswärtsteam. */
export function SportsMatchRow({ match, day }: { match: SportsMatch; day?: string }) {
  const state = sportsMatchState(match);
  const score = footballScoreSummary(match);
  const link = sportsMatchLink(match);
  const played = state.tone === "live" || state.tone === "done";
  const winner =
    state.tone !== "done" || match.homeGoals === match.awayGoals
      ? null
      : (match.homeGoals ?? 0) > (match.awayGoals ?? 0)
        ? "home"
        : "away";
  const matchDay = sportsDayKey(match.kickOffUtc);
  // Steht die Zeile unter einem anderen Tag, zählt zuerst, wann gespielt wird.
  const otherDay =
    day && matchDay && matchDay !== day && state.tone !== "live" && sportsDayLabel(matchDay, day);
  const content = (
    <>
      <span className="alo-sports-row-state" data-tone={state.tone} title={state.hint}>
        {otherDay ? (
          <>
            {otherDay} <span className="sr-only">{state.short}</span>
          </>
        ) : (
          state.short
        )}
      </span>
      <span
        className="alo-sports-row-team"
        data-side="home"
        data-won={winner === "home" || undefined}
      >
        <span>{match.homeShort ?? match.home}</span>
        <TeamBadge team={match.home} icon={match.homeIcon} />
      </span>
      <span className="alo-sports-row-middle" data-tone={state.tone}>
        {played ? (
          <>
            <b>{score.score}</b>
            {score.missing && <span className="sr-only"> Spielstand nicht gemeldet</span>}
          </>
        ) : (
          <time dateTime={match.kickOffUtc ?? undefined} title={formatKickOff(match.kickOffUtc)}>
            {sportsKickoffTime(match.kickOffUtc) ?? "offen"}
          </time>
        )}
      </span>
      <span className="alo-sports-row-team" data-won={winner === "away" || undefined}>
        <TeamBadge team={match.away} icon={match.awayIcon} />
        <span>{match.awayShort ?? match.away}</span>
      </span>
    </>
  );
  return (
    <li>
      {link ? (
        <Link {...link} className="alo-sports-row">
          {content}
        </Link>
      ) : (
        <div className="alo-sports-row">{content}</div>
      )}
    </li>
  );
}

/** Karte mit Kopfzeile und Spielen, wahlweise ein- und ausklappbar. */
export function SportsMatchCard({
  mark,
  title,
  meta,
  competitionId,
  matches,
  day,
  collapsible = true,
  children,
}: {
  mark?: ReactNode;
  title: string;
  meta?: string;
  competitionId?: string;
  matches: readonly SportsMatch[];
  /** Tag, für den die Karte steht. Spiele an anderen Tagen zeigen ihr Datum. */
  day?: string;
  collapsible?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const id = useId();
  const Chevron = open ? ChevronUp : ChevronDown;
  const name = (
    <>
      {mark}
      <span>{title}</span>
      {meta && <small>{meta}</small>}
    </>
  );
  return (
    <section className="alo-sports-card" aria-labelledby={`${id}-title`}>
      <header data-collapsible={collapsible || undefined}>
        <h2 id={`${id}-title`}>
          {competitionId ? (
            <Link to="/football" search={{ liga: competitionId }}>
              {name}
            </Link>
          ) : (
            <span>{name}</span>
          )}
        </h2>
        {collapsible && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-label={`${title}: Spiele ${open ? "einklappen" : "ausklappen"}`}
            onClick={() => setOpen(!open)}
          >
            <Chevron aria-hidden="true" />
          </button>
        )}
      </header>
      <div id={`${id}-list`} hidden={!open}>
        {children}
        {matches.length > 0 && (
          <ul>
            {matches.map((match) => (
              <SportsMatchRow key={`${match.dataset}:${match.id}`} match={match} day={day} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const RESULT_NAMES = { S: "Sieg", U: "Unentschieden", N: "Niederlage" } as const;

export function SportsForm({ entries }: { entries: readonly SportsFormEntry[] }) {
  return (
    <span className="alo-sports-form">
      {entries.map(({ match, result, opponent }) => {
        const label = `${RESULT_NAMES[result]} gegen ${opponent}, ${match.homeGoals}:${match.awayGoals}`;
        return (
          <span key={match.id} data-result={result} title={label}>
            <span aria-hidden="true">{result}</span>
            <span className="sr-only">{label}. </span>
          </span>
        );
      })}
      {entries.length === 0 && <span className="alo-sports-form-none">–</span>}
    </span>
  );
}

/** Ligaliste: auf dem Handy eine waagerechte Reihe, am Rechner eine Spalte links. */
export function CompetitionNav({
  competitions,
  current,
  title,
}: {
  competitions: readonly SportsCompetition[];
  current?: string;
  title: string;
}) {
  return (
    <nav className="alo-sports-leagues" data-current={current} aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {competitions.map((competition) => (
          <li key={competition.id}>
            <Link
              to="/football"
              search={{ liga: competition.id }}
              aria-current={competition.id === current ? "page" : undefined}
            >
              <CompetitionMark competition={competition} />
              <span>{competition.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SportsSources({ children }: { children?: ReactNode }) {
  return (
    <details className="alo-sports-sources">
      <summary>Quellen und Datenschutz</summary>
      {children}
      <p>
        Spielpläne und Ergebnisse kommen von OpenLigaDB und TheSportsDB. Beide Quellen bieten keine
        laufenden Spielminuten; als laufend gilt ein Spiel nur, wenn die Quelle es so meldet.
        Fehlende Werte bleiben leer. Die Wappen gehören den jeweiligen Vereinen.
      </p>
      <p>
        OpenLigaDB-Daten und Wappen lädt dein Browser direkt. TheSportsDB-Daten kommen über Alo mit
        dem öffentlichen Gratiszugang und können begrenzt oder vorübergehend nicht verfügbar sein.
        Lieblingsteams sind in deinem Konto auf diesem Gerät gespeichert, ohne
        Cloud-Synchronisierung.
      </p>
    </details>
  );
}
