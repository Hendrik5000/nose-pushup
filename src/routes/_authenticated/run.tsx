import "@/alo-run-compact.css";
import { DesignView } from "@/components/DesignView";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Square } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { lazyPart, useWarmParts } from "@/components/alo/lazy-part";
import { RunBestList, RunList } from "@/components/run/RunHistory";
import { ExerciseFigure } from "@/components/training/ExerciseFigure";
import { RunReport } from "@/components/run/RunReport";
import { RunRoute } from "@/components/run/RunRoute";
import { RunWeeks } from "@/components/run/RunWeeks";
import { useRunRecorder } from "@/hooks/useRunRecorder";
import { celebrate } from "@/lib/alo-alive";
import { feedbackSuccess } from "@/lib/feedback";
import { formatDecimal } from "@/lib/format-number";
import { onQueueChange, saveOrQueue } from "@/lib/offline-queue";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { readUnsavedRun, writeUnsavedRun, type UnsavedRun } from "@/lib/run-draft";
import {
  averagePace,
  currentPace,
  expectedTime,
  formatPace,
  formatRunTime,
  kilometreSplits,
  MIN_RUN_M,
  roughTime,
  thinPath,
  type RunSummary,
} from "@/lib/run-track";
import { speak } from "@/lib/voice";

export const Route = createFileRoute("/_authenticated/run")({
  head: () => ({
    meta: [
      { title: "Lauf aufzeichnen — Alo" },
      {
        name: "description",
        content:
          "Zeichne deine Läufe per GPS auf: Distanz, Tempo, Dauer und Kalorien in einer Ansicht.",
      },
      { property: "og:title", content: "Lauf aufzeichnen — Alo" },
      { property: "og:description", content: "GPS-Lauftracking mit Distanz, Tempo und Kalorien." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RunPage,
});

/** Opened only to look at one run again. */
const RunDialog = lazyPart(() => import("@/components/run/RunDialog").then((m) => m.RunDialog), {
  fallback: () => null,
});

/** Enough for the weeks and the bests; the routes are read one by one. */
const RUN_LIMIT = 200;
const NO_RUNS: RunSummary[] = [];

async function readRuns() {
  const rows = rowsOrThrow(
    await supabase
      .from("runs")
      .select("id, distance_m, duration_ms, calories, created_at")
      .order("created_at", { ascending: false })
      .limit(RUN_LIMIT),
  );
  return (rows ?? []) as RunSummary[];
}

type Result = { run: UnsavedRun; state: "saving" | "saved" | "queued" | "failed" };

/** Kilometres times weight: about what running costs, at any pace. */
const energy = (metres: number, weight: number) => Math.round((metres / 1000) * weight * 1.036);

function RunPage() {
  // Known without asking the server: a run mostly ends outdoors, often without a connection.
  const { user } = Route.useRouteContext();
  const recorder = useRunRecorder(user.id);
  const { phase, track, elapsed, gps, goal, start, togglePause } = recorder;
  const active = phase !== "idle";
  const paused = phase === "paused";
  const {
    data: knownRuns,
    failed: runsError,
    loading: runsReading,
    reload: loadRuns,
  } = usePageData(user.id, readRuns, "runs");
  const runs = knownRuns ?? NO_RUNS;
  const runsLoading = runsReading && !knownRuns;
  const [result, setResult] = useState<Result | null>(() => {
    const run = readUnsavedRun(user.id);
    return run && { run, state: "failed" };
  });
  const [note, setNote] = useState("");
  const [opened, setOpened] = useState<RunSummary | null>(null);
  const [weight, setWeight] = useState<number>(75);
  useWarmParts([RunDialog]);

  // While a run is being recorded the dock is away, so a stray tap cannot end it.
  useEffect(() => {
    if (!active) return;
    document.documentElement.dataset.aloRunning = "true";
    return () => {
      delete document.documentElement.dataset.aloRunning;
    };
  }, [active]);

  useEffect(() => {
    (async () => {
      const { data: p } = await supabase
        .from("profiles")
        .select("weight_kg")
        .eq("id", user.id)
        .maybeSingle();
      if (p?.weight_kg) setWeight(Number(p.weight_kg));
    })();
  }, [user.id]);

  // A run that waited on the device has been sent.
  useEffect(() => onQueueChange(() => navigator.onLine && void loadRuns()), [loadRuns]);

  const splits = useMemo(
    () =>
      kilometreSplits(track.points, {
        distance_m: track.distance,
        duration_ms: track.points.at(-1)?.e ?? 0,
      }).filter((split) => split.metres === 1000),
    [track],
  );
  const lastSplit = splits.at(-1);
  const told = useRef(splits.length);
  useEffect(() => {
    const before = told.current;
    told.current = splits.length;
    if (splits.length <= before || !lastSplit) return;
    const seconds = Math.round(lastSplit.ms / 1000);
    const reached = goal > 0 && lastSplit.km === goal ? " Ziel erreicht." : "";
    feedbackSuccess();
    celebrate();
    speak(
      `Kilometer ${lastSplit.km}. ${Math.floor(seconds / 60)} Minuten ${seconds % 60}.${reached}`,
    );
  }, [splits, lastSplit, goal]);

  const saveRun = async (run: UnsavedRun) => {
    setResult({ run, state: "saving" });
    // Until it is saved the run stays on the device, whatever happens to the page.
    writeUnsavedRun(user.id, run);
    const { queued, error } = await saveOrQueue("runs", run);
    if (!error) writeUnsavedRun(user.id, null);
    setResult({ run, state: error ? "failed" : queued ? "queued" : "saved" });
    if (!error && !queued) void loadRuns();
  };

  const begin = () => {
    setNote("");
    start();
  };
  const finish = async () => {
    const { distance, elapsed: total, points } = recorder.stop();
    if (distance < MIN_RUN_M) {
      setNote("Unter 10 Metern speichert Alo keinen Lauf.");
      return;
    }
    await saveRun({
      // Fixed from the start, so another attempt cannot save the same run twice.
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      user_id: user.id,
      distance_m: Math.round(distance),
      duration_ms: Math.round(total),
      calories: energy(distance, weight),
      path: thinPath(points),
    });
  };
  const discard = () => {
    writeUnsavedRun(user.id, null);
    setResult(null);
  };

  const km = track.distance / 1000;
  const expected = expectedTime(runs, goal);
  const live = [
    ["Zeit", formatRunTime(elapsed), ""],
    ["Tempo jetzt", formatPace(paused ? null : currentPace(track.points, elapsed)), "/km"],
    [
      "Tempo im Schnitt",
      formatPace(averagePace({ distance_m: track.distance, duration_ms: elapsed })),
      "/km",
    ],
    ["Energie", String(energy(track.distance, weight)), "kcal"],
  ];

  const distanceGoal = (
    <div className="alo-run-goal">
      <p id="alo-run-goal-name">Distanzziel</p>
      <div role="group" aria-labelledby="alo-run-goal-name">
        {[0, 3, 5, 10].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={goal === n}
            onClick={() => recorder.setGoal(n)}
          >
            {n ? `${n} km` : "Frei"}
          </button>
        ))}
      </div>
    </div>
  );

  /** What the runner needs to know at a glance, and nothing to read. */
  const liveRun = (
    <>
      <div className="alo-run-hero" data-figure-card="" data-live="">
        <ExerciseFigure id="run" moving={!paused && gps.ready} />
        <p className="alo-run-distance-number font-display">
          {formatDecimal(km, 2)} <span>km</span>
        </p>
        {goal > 0 && (
          <div className="alo-run-progress">
            <progress aria-label="Distanzfortschritt" value={Math.min(goal, km)} max={goal} />
            <p>
              {km >= goal
                ? `Ziel erreicht: ${goal} km`
                : `Noch ${formatDecimal(goal - km, 2)} von ${goal} km`}
            </p>
          </div>
        )}
      </div>
      <dl className="alo-run-stats" data-count="4">
        {live.map(([label, value, unit]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value} {unit && <small>{unit}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="alo-run-note" role="status">
        {paused
          ? recorder.resumed
            ? "Dein Lauf ist pausiert, seit du die Seite verlassen hast."
            : "Pausiert. Der Weg bis zum Fortsetzen zählt nicht mit."
          : !gps.ready
            ? "GPS-Signal wird gesucht. Unter freiem Himmel geht es am schnellsten."
            : lastSplit
              ? `Kilometer ${lastSplit.km} in ${formatPace(lastSplit.ms)}`
              : recorder.awake
                ? ""
                : "Lass den Bildschirm an, sonst misst dein Handy die Strecke nicht weiter."}
      </p>
      <div className="alo-run-actions">
        <button type="button" onClick={togglePause} data-primary={paused || undefined}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {paused ? "Fortsetzen" : "Pause"}
        </button>
        <button type="button" onClick={() => void finish()}>
          <Square aria-hidden="true" />
          Beenden
        </button>
      </div>
      <RunRoute points={track.points} live />
      {distanceGoal}
    </>
  );

  const finishedRun = result && (
    <>
      <h2>{result.state === "failed" ? "Dein Lauf wartet noch" : "Geschafft"}</h2>
      <RunReport run={result.run} path={result.run.path} />
      {result.state === "failed" ? (
        <>
          <LoadProblem onRetry={() => void saveRun(result.run)}>
            Dein Lauf über {formatDecimal(result.run.distance_m / 1000, 2)} km ist noch nicht
            gespeichert. Alo hebt ihn auf diesem Gerät auf.
          </LoadProblem>
          <button type="button" className="alo-run-more" onClick={discard}>
            Lauf verwerfen
          </button>
        </>
      ) : (
        <>
          <p className="alo-run-note" role="status">
            {result.state === "saving"
              ? "Wird gespeichert …"
              : result.state === "queued"
                ? "Auf diesem Gerät gespeichert. Alo überträgt den Lauf, sobald die Verbindung wieder da ist."
                : "Lauf gespeichert."}
          </p>
          <div className="alo-run-actions">
            <button
              type="button"
              data-primary=""
              disabled={result.state === "saving"}
              onClick={() => setResult(null)}
            >
              Fertig
            </button>
          </div>
        </>
      )}
    </>
  );

  const newRun = (
    <>
      <div className="alo-run-hero" data-figure-card="">
        <ExerciseFigure id="run" />
        <div className="alo-run-plan" aria-live="polite">
          <h2>{goal ? `${goal} Kilometer` : "Freier Lauf"}</h2>
          <p>
            {expected
              ? `Etwa ${roughTime(expected)} in deinem üblichen Tempo`
              : goal
                ? "Alo sagt dir jeden Kilometer an."
                : "Lauf los, so weit du willst."}
          </p>
        </div>
        {distanceGoal}
        <div className="alo-run-actions">
          <button type="button" data-primary="" onClick={begin}>
            <Play aria-hidden="true" />
            Lauf starten
          </button>
        </div>
      </div>
      {gps.problem && (
        <p role="alert" data-studio-detail="gps" className="alo-run-note" data-problem="">
          {gps.problem}
        </p>
      )}
      <p className="alo-run-note" role="status">
        {note}
      </p>
      {runs.length > 0 && <RunWeeks runs={runs} />}
    </>
  );

  const runHistory = (id: string) => (
    <section id={id} data-nav-target="run-history" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Letzte Läufe</h2>
      {runsLoading && (
        <LoadWaiting onRetry={() => void loadRuns()}>Läufe werden geladen …</LoadWaiting>
      )}
      {runsError && (
        <LoadProblem onRetry={() => void loadRuns()}>
          Deine Läufe konnten nicht geladen werden.
        </LoadProblem>
      )}
      {!runsLoading && !runsError && runs.length === 0 && (
        <p className="alo-run-empty">
          Noch kein Lauf aufgezeichnet. Nach deinem ersten Lauf siehst du hier Strecke, Zeit und
          Tempo.
        </p>
      )}
      {runs.length > 0 && <RunList runs={runs} onOpen={setOpened} />}
    </section>
  );
  const runHeader = (
    <AppPageHeader
      title="Laufen"
      actions={
        active && (
          <span className="alo-run-status" data-gps={paused ? "off" : gps.ready ? "on" : "search"}>
            {paused
              ? "Pausiert"
              : gps.ready
                ? `GPS ±${Math.round(gps.accuracy ?? 0)} m`
                : "GPS sucht"}
          </span>
        )
      }
    />
  );
  const consoleView = active ? liveRun : (finishedRun ?? newRun);
  const overview = !active && !result && <RunBestList runs={runs} onOpen={setOpened} />;
  const dialog = opened && (
    <RunDialog
      run={opened}
      onClose={() => setOpened(null)}
      onDeleted={() => {
        setOpened(null);
        void loadRuns();
      }}
    />
  );

  return (
    <>
      <DesignView variant="sport">
        <main className="sport-only alo-run-page mx-auto min-h-[100dvh] w-full max-w-2xl px-5 py-6 sm:px-8">
          {runHeader}
          <section
            id="run-console"
            data-nav-target="run-console"
            aria-label="Laufkonsole"
            className="alo-run-console"
            data-phase={result ? "finished" : phase}
          >
            {consoleView}
          </section>
          {overview}
          {!active && runHistory("run-history")}
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="classic-only alo-run-page mx-auto min-h-[100dvh] w-full max-w-2xl px-5 pt-6">
          {runHeader}
          <section
            id="run-console-classic"
            data-nav-target="run-console"
            aria-label="Laufkonsole"
            className="alo-run-console"
            data-phase={result ? "finished" : phase}
          >
            {consoleView}
          </section>
          {overview}
          {!active && runHistory("run-history-classic")}
        </main>
      </DesignView>
      {dialog}
    </>
  );
}
