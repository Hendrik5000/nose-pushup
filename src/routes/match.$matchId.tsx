import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { HomeAppMenuLayout } from "@/components/HomeAppMenuLayout";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import {
  FOOTBALL_OPENLIGADB_COMPETITIONS,
  currentFootballSeason,
  footballApiUrl,
  footballCompetitionMatchPath,
  footballMatchProgress,
  formatFootballScorer,
  formatKickOff,
  parseFootballMatches,
  type FootballMatch,
} from "@/lib/football";

export const Route = createFileRoute("/match/$matchId")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Alo Fußball — Spieldetails" },
      {
        name: "description",
        content:
          "Spieldetails aus echten OpenLigaDB-Daten: Endstand, Halbzeitstand, Torschützen mit Spielminute und Spielort.",
      },
    ],
  }),
  component: MatchDetailPage,
});

const PROGRESS_LABEL: Record<string, { label: string; className: string }> = {
  finished: { label: "Beendet", className: "bg-emerald-500/15 text-emerald-300" },
  running: { label: "Läuft", className: "bg-amber-500/15 text-amber-300" },
  open: { label: "Offen", className: "bg-muted text-muted-foreground" },
  scheduled: { label: "Angesetzt", className: "bg-primary/10 text-primary" },
};

function TeamHeader({
  name,
  icon,
  goals,
  align,
}: {
  name: string;
  icon: string | null;
  goals: number | null;
  align: "left" | "right";
}) {
  const iconElement = icon ? (
    <img
      src={icon}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      className="h-10 w-10 shrink-0 rounded-full bg-muted/40 object-contain p-1"
    />
  ) : null;
  const scoreElement = (
    <span className="shrink-0 text-4xl font-black tabular-nums sm:text-5xl">{goals ?? "–"}</span>
  );
  return (
    <div
      className={`flex min-w-0 flex-1 items-center gap-3 ${align === "right" ? "flex-row" : "flex-row-reverse"}`}
    >
      {iconElement}
      <p className="min-w-0 flex-1 text-sm font-semibold sm:text-base">{name}</p>
      {scoreElement}
    </div>
  );
}

function MatchDetailPage() {
  const { matchId } = Route.useParams();
  const [state, setState] = useState<"loading" | "ready" | "error" | "notfound">("loading");
  const [match, setMatch] = useState<FootballMatch | null>(null);
  const [competitionLabel, setCompetitionLabel] = useState("");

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
    return () => {
      active = false;
    };
  }, [matchId]);

  const progress = match ? footballMatchProgress(match) : null;
  const progressInfo = progress ? PROGRESS_LABEL[progress] : null;
  const scorers = match?.scorers ?? [];
  const hasTimeline = match !== null && match.finished && scorers.length > 0;

  return (
    <StandaloneAppShell>
      <HomeAppMenuLayout
        eyebrow="ALO FUSSBALL · SPIELDETAILS"
        title={match ? `${match.home} — ${match.away}` : "Spieldetails"}
        description="Endstand, Halbzeitstand und Torschützen aus echten OpenLigaDB-Daten."
        sidebar={
          <div className="flex flex-col gap-2">
            <p className="px-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              Navigation
            </p>
            <Link
              to="/sports"
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-card"
            >
              <ArrowLeft className="mr-2 inline h-4 w-4" aria-hidden="true" />
              Sports-Übersicht
            </Link>
            <Link
              to="/football"
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-card"
            >
              Alo Fußball
            </Link>
            <Link
              to="/marketplace"
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-card"
            >
              Marketplace
            </Link>
          </div>
        }
      >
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
                  {formatKickOff(match.kickOffUtc)}
                </span>
                <span className="flex items-center gap-2">
                  {match.groupName && <span>{match.groupName}</span>}
                  {progressInfo && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${progressInfo.className}`}
                      title={
                        progress === "running"
                          ? "Aus Ansetzungszeit abgeleitet — OpenLigaDB meldet kein Live-Tracking."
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
              <div className="mt-4 flex items-center gap-3">
                <TeamHeader
                  name={match.home}
                  icon={match.homeIcon ?? null}
                  goals={match.homeGoals}
                  align="right"
                />
                <span className="shrink-0 text-lg font-bold text-muted-foreground">:</span>
                <TeamHeader
                  name={match.away}
                  icon={match.awayIcon ?? null}
                  goals={match.awayGoals}
                  align="left"
                />
              </div>
              {match.halfTime && match.finished && (
                <p className="mt-3 text-center text-xs text-muted-foreground alo-tabular">
                  Halbzeit: {match.halfTime.home} : {match.halfTime.away}
                </p>
              )}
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
                <ol className="mt-3 space-y-2">
                  {scorers.map((scorer, index) => (
                    <li
                      key={`${scorer.name}-${scorer.minute ?? "x"}-${index}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/60 px-3 py-2 text-sm"
                    >
                      <span
                        className={`min-w-0 flex-1 truncate ${scorer.team === "home" ? "text-right" : "text-left order-last"}`}
                      >
                        {formatFootballScorer(scorer)}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {scorer.minute !== null ? `${scorer.minute}'` : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  {match.finished
                    ? "Für dieses Spiel sind keine Torschützen gemeldet."
                    : "Torschützen erscheinen hier, sobald das Spiel beendet ist."}
                </p>
              )}
            </section>

            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              Diese Detailansicht zeigt ausschließlich echte OpenLigaDB-Daten: Endstand,
              Halbzeitstand, Torschützen und Spielort. Aufstellungen, Ballbesitz oder
              Schussstatistiken bietet die Quelle nicht — dafür erfinden wir nichts.
            </p>
          </>
        )}
      </HomeAppMenuLayout>
    </StandaloneAppShell>
  );
}
