import "@/alo-sports-compact.css";
import "@/studio-details.css";
import { FootballMatchStats } from "@/components/FootballMatchStats";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { AloHomeLink } from "@/components/AloHomeLink";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import {
  FOOTBALL_OPENLIGADB_COMPETITIONS,
  currentFootballSeason,
  footballApiUrl,
  footballCompetitionMatchPath,
  footballMatchProgress,
  footballScoreSummary,
  footballTeamInitials,
  formatFootballScorer,
  formatFootballScorerTime,
  formatKickOff,
  parseFootballMatches,
  type FootballMatch,
} from "@/lib/football";

export const Route = createFileRoute("/match/$matchId")({
  ssr: false,
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://api.openligadb.de" },
      { rel: "dns-prefetch", href: "https://api.openligadb.de" },
    ],
    meta: [
      { title: "Alo Sports — Spieldetails" },
      {
        name: "description",
        content:
          "Spieldetails aus echten OpenLigaDB-Daten: Endstand, Halbzeitstand, Torschützen mit Spielminute und Spielort.",
      },
    ],
  }),
  component: MatchDetailPage,
});

// Auto-Refresh alle 60 s wie in der Spielliste — nur bei sichtbarem Tab und
// nur solange das Spiel nicht beendet ist (beendete Spiele ändern sich nicht mehr).
const FOOTBALL_MATCH_REFRESH_INTERVAL_MS = 60_000;

const PROGRESS_LABEL: Record<string, { label: string; className: string }> = {
  finished: { label: "Beendet", className: "bg-emerald-500/15 text-emerald-300" },
  running: { label: "Läuft", className: "bg-amber-500/15 text-amber-300" },
  open: { label: "Offen", className: "bg-muted text-muted-foreground" },
  postponed: { label: "Verschoben", className: "bg-muted text-muted-foreground" },
  cancelled: { label: "Abgesagt", className: "bg-muted text-muted-foreground" },
  suspended: { label: "Unterbrochen", className: "bg-muted text-muted-foreground" },
  scheduled: { label: "Angesetzt", className: "bg-primary/10 text-primary" },
};

function TeamHeader({
  name,
  icon,
  side,
}: {
  name: string;
  icon: string | null;
  side: "Heim" | "Auswärts";
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      {icon && !failed ? (
        <img
          src={icon}
          alt=""
          width={48}
          height={48}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-12 w-12 shrink-0 rounded-full bg-muted/40 object-contain p-1"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted/60 text-xs font-semibold"
        >
          {footballTeamInitials(name)}
        </span>
      )}
      <p className="text-xs text-muted-foreground">{side}</p>
      <p className="min-w-0 max-w-full break-words text-sm font-semibold leading-tight sm:text-base">
        {name}
      </p>
    </div>
  );
}

function MatchScoreboard({ match }: { match: FootballMatch }) {
  const score = footballScoreSummary(match);
  return (
    <div className="mt-4">
      <div className="text-center">
        <p className="text-xs font-medium text-muted-foreground">{score.label}</p>
        <p className="mt-1 break-words text-4xl font-bold tabular-nums sm:text-5xl">
          {score.score}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 items-start gap-3">
        <TeamHeader
          key={`home:${match.home}:${match.homeIcon ?? ""}`}
          name={match.home}
          icon={match.homeIcon ?? null}
          side="Heim"
        />
        <TeamHeader
          key={`away:${match.away}:${match.awayIcon ?? ""}`}
          name={match.away}
          icon={match.awayIcon ?? null}
          side="Auswärts"
        />
      </div>
      {score.missing && (
        <p className="mt-3 text-center text-xs text-muted-foreground">Spielstand nicht gemeldet</p>
      )}
      {score.outcome && (
        <p className="mt-3 break-words text-center text-sm font-medium">{score.outcome}</p>
      )}
      {match.halfTime && (
        <p className="mt-3 text-center text-xs text-muted-foreground alo-tabular">
          Halbzeit: {match.halfTime.home} : {match.halfTime.away}
        </p>
      )}
    </div>
  );
}

function MatchDetailPage() {
  const { matchId } = Route.useParams();
  const [state, setState] = useState<"loading" | "ready" | "error" | "notfound">("loading");
  const [match, setMatch] = useState<FootballMatch | null>(null);
  const [competitionLabel, setCompetitionLabel] = useState("");

  const matchRef = useRef<FootballMatch | null>(null);
  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    let active = true;
    setState("loading");
    setMatch(null);
    const params = new URLSearchParams(window.location.search);
    const shortcut = params.get("comp");
    const seasonParam = Number(params.get("season"));
    const season =
      Number.isFinite(seasonParam) && seasonParam > 0 ? seasonParam : currentFootballSeason();
    if (!shortcut) {
      // Ohne Wettbewerb-Parameter kann der Datensatz nicht ehrlich ermittelt werden.
      setCompetitionLabel("");
      setState("notfound");
      return;
    }
    const competition = FOOTBALL_OPENLIGADB_COMPETITIONS.find((entry) =>
      entry.datasets.some((dataset) => dataset.shortcut === shortcut),
    );
    const datasetLabel =
      competition?.datasets.find((dataset) => dataset.shortcut === shortcut)?.label ?? shortcut;
    setCompetitionLabel(datasetLabel);
    if (!competition) {
      setState("notfound");
      return;
    }
    const load = () => {
      fetch(footballApiUrl(footballCompetitionMatchPath(shortcut, season)))
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
        .then((value) => {
          if (!active) return;
          const matches = parseFootballMatches(value);
          const found = matches.find((candidate) => String(candidate.id) === matchId) ?? null;
          setMatch(found);
          setState(found ? "ready" : "notfound");
        });
    };
    load();
    // Ehrlicher Auto-Refresh: nur sichtbarer Tab, nur solange das Spiel läuft —
    // beendete Spiele bleiben unangetastet (kein Hintergrund-Polling).
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const current = matchRef.current;
      if (current && footballMatchProgress(current) === "finished") return;
      load();
    }, FOOTBALL_MATCH_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [matchId]);

  const progress = match ? footballMatchProgress(match) : null;
  const progressInfo = progress ? PROGRESS_LABEL[progress] : null;
  const scorers = match?.scorers ?? [];
  const hasTimeline = match !== null && match.finished && scorers.length > 0;
  const timedScorers = scorers.filter((scorer) => scorer.minute !== null);
  const untimedScorers = scorers.filter((scorer) => scorer.minute === null);

  return (
    <StandaloneAppShell>
      <main
        id="alo-hauptinhalt"
        data-alo-menu-surface="true"
        aria-labelledby="match-detail-heading"
        data-studio-match=""
        className="alo-site-directory-page relative mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-4 pb-12 sm:px-6 lg:max-w-5xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border/60 pb-4 pt-5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              ALO FUSSBALL · SPIELDETAILS
            </p>
            <h1
              id="match-detail-heading"
              className="mt-0.5 break-words text-2xl font-bold tracking-tight sm:text-3xl"
            >
              {match ? `${match.home} — ${match.away}` : "Spieldetails"}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Endstand, Halbzeitstand und Torschützen aus echten OpenLigaDB-Daten. Solange das Spiel
              nicht beendet ist, aktualisiert sich diese Seite alle 60 Sekunden (nur im sichtbaren
              Tab).
            </p>
          </div>
          <AloHomeLink className="shrink-0 border-border/70 bg-card/70 px-3" />
        </header>
        {state === "loading" && (
          <p className="text-sm text-muted-foreground">Spieldetails werden geladen …</p>
        )}
        {state === "notfound" && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {competitionLabel
              ? `Dieses Spiel wurde im ${competitionLabel}-Datensatz nicht gefunden. Bitte öffne es erneut von der Spielliste.`
              : "Dieses Spiel kann ohne Wettbewerb-Referenz nicht geladen werden. Bitte öffne es erneut von der Spielliste."}
          </p>
        )}
        {state === "error" && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            Die Spieldaten sind gerade nicht erreichbar. Bitte versuche es später erneut.
          </p>
        )}

        {state === "ready" && match && (
          <>
            <section
              className="rounded-3xl border border-border/70 bg-card/70 p-5 sm:p-6"
              aria-labelledby="match-detail-title"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatKickOff(match.kickOffUtc, undefined, true)}
                </span>
                <span className="flex items-center gap-2">
                  {match.groupName && <span>{match.groupName}</span>}
                  {progressInfo && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${progressInfo.className}`}
                      title={
                        progress === "open"
                          ? "Anstoßzeit verstrichen; Status nicht bestätigt. OpenLigaDB meldet kein Live-Tracking."
                          : undefined
                      }
                    >
                      {progressInfo.label}
                    </span>
                  )}
                </span>
              </div>
              <h2 id="match-detail-title" className="sr-only">
                {match.home} gegen {match.away}
              </h2>
              <MatchScoreboard match={match} />
              {match.venue && (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {match.venue}
                </p>
              )}
            </section>

            <section aria-labelledby="timeline-title" className="mt-6">
              <h2 id="timeline-title" className="text-lg font-bold">
                Torschützen
              </h2>
              {hasTimeline ? (
                <>
                  <ol className="mt-3 space-y-2">
                    {timedScorers.map((scorer, index) => (
                      <li
                        key={`${scorer.name}-${scorer.minute ?? "x"}-${index}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 px-3 py-2 text-sm"
                      >
                        <span
                          className={`min-w-0 flex-1 break-words ${scorer.team === "home" ? "text-right" : scorer.team === "away" ? "text-left order-last" : "text-center"}`}
                        >
                          {formatFootballScorer(scorer, false)}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {formatFootballScorerTime(scorer)}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {untimedScorers.length > 0 && (
                    <section className="mt-4">
                      <h3 className="text-sm font-semibold">Zeit nicht verfügbar</h3>
                      <ul className="mt-2 space-y-2 text-sm">
                        {untimedScorers.map((scorer, index) => (
                          <li key={index}>{formatFootballScorer(scorer, false)}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  {match.finished
                    ? "Für dieses Spiel sind keine Torschützen gemeldet."
                    : "Torschützen erscheinen hier, sobald das Spiel beendet ist."}
                </p>
              )}
            </section>

            <FootballMatchStats key={match.id} match={match} />
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              Diese Detailansicht zeigt ausschließlich echte OpenLigaDB-Daten: Endstand,
              Halbzeitstand, Torschützen und Spielort. Aufstellungen, Ballbesitz oder
              Schussstatistiken bietet die Quelle nicht — dafür erfinden wir nichts.
            </p>
          </>
        )}
      </main>
    </StandaloneAppShell>
  );
}
