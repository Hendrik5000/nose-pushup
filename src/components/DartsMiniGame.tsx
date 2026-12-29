import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  GameMenuPreferencesPanel,
  useGameMenuPreferences,
} from "@/components/settings/GameMenuPreferencesPanel";
import { ArrowLeft, Bot, RotateCcw, Swords, Target, Trophy, UserRound } from "lucide-react";
import {
  averageDartsVisit,
  createDartsMatch,
  DARTS_START_SCORE,
  finishDartsProfile,
  possibleDartsFinish,
  readDartsProfile,
  sampleAiDarts,
  saveDartsProfile,
  scoreDartsVisit,
  type DartsMatch,
  type DartsProfile,
} from "@/lib/darts-match";
import { formatDecimal } from "@/lib/format-number";
import { DartsDistanceStage } from "./DartsDistanceStage";
import { DartsThrowStage } from "@/components/DartsThrowStage";
import { DartsOnlineDuel } from "@/components/DartsOnlineDuel";
import type { BoardMarker } from "@/components/DartsBoard";
import { isValidDartScore } from "@/lib/darts-board";
import { claimDartsMatchXp, type DartsXpClaimResult } from "@/lib/darts-xp.functions";

type Props = { userId: string };
type LocalSaveStatus = "idle" | "saved" | "failed";
type XpClaimFeedback = DartsXpClaimResult["status"] | "checking" | "failed" | null;
type RecordedDart = BoardMarker & { score: number };

export function DartsMiniGame({ userId }: Props) {
  const claimDartsXp = useServerFn(claimDartsMatchXp);
  const [profile, setProfile] = useState<DartsProfile>(() => readDartsProfile(userId));
  const [match, setMatch] = useState<DartsMatch>(() => createDartsMatch());
  const [distance, setDistance] = useState(false);
  const [onlineMode, setOnlineMode] = useState(false);
  const [entry, setEntry] = useState("");
  const [entryError, setEntryError] = useState("");
  const [pendingDarts, setPendingDarts] = useState<RecordedDart[]>([]);
  const [localSaveStatus, setLocalSaveStatus] = useState<LocalSaveStatus>("idle");
  const [xpClaimFeedback, setXpClaimFeedback] = useState<XpClaimFeedback>(null);
  const [paused, setPaused] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
  const gamePreferences = useGameMenuPreferences(userId, "darts");
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsBackRef = useRef<HTMLButtonElement>(null);
  const pausedRef = useRef(false);
  const roundEpoch = useRef(0);
  const pauseDialogRef = useRef<HTMLDialogElement>(null);
  const pauseButtonRef = useRef<HTMLButtonElement>(null);
  const handledFinish = useRef(false);
  const scoreInputRef = useRef<HTMLInputElement>(null);

  const finishMatch = useCallback(
    (completed: DartsMatch) => {
      if (completed.status !== "finished" || handledFinish.current) return;
      handledFinish.current = true;
      const playerWon = completed.winner === "player";
      const updatedProfile = finishDartsProfile(
        profile,
        averageDartsVisit(completed.playerVisits),
        playerWon,
      );
      setProfile(updatedProfile);
      setLocalSaveStatus(saveDartsProfile(userId, updatedProfile) ? "saved" : "failed");
      if (playerWon) {
        setXpClaimFeedback("checking");
        void claimDartsXp()
          .then((result) => setXpClaimFeedback(result.status))
          .catch(() => setXpClaimFeedback("failed"));
      }
    },
    [claimDartsXp, profile, userId],
  );

  useEffect(() => {
    if (onlineMode || paused || match.status !== "playing" || match.turn !== "ai") return;
    const epoch = roundEpoch.current;
    const timer = window.setTimeout(() => {
      if (pausedRef.current || epoch !== roundEpoch.current) return;
      const darts = sampleAiDarts(profile.aiSkill);
      const points = darts.reduce((sum, value) => sum + value, 0);
      const next = scoreDartsVisit(match, "ai", points, darts);
      setMatch(next);
      if (next.status === "finished") finishMatch(next);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [finishMatch, match, onlineMode, paused, profile.aiSkill]);

  useEffect(() => {
    const dialog = pauseDialogRef.current;
    if (!dialog) return;
    if (paused && !dialog.open) dialog.showModal();
    else if (!paused && dialog.open) {
      dialog.close();
      pauseButtonRef.current?.focus();
    }
  }, [paused]);

  useEffect(() => {
    if (!paused) return;
    if (pauseSettingsOpen) settingsBackRef.current?.focus();
  }, [paused, pauseSettingsOpen]);

  const closePauseSettings = () => {
    setPauseSettingsOpen(false);
    // The original button is remounted after the state change.
    requestAnimationFrame(() => settingsButtonRef.current?.focus());
  };

  const openPause = () => {
    if (match.status !== "playing") return;
    pausedRef.current = true;
    roundEpoch.current++;
    setConfirmRestart(false);
    setPauseSettingsOpen(false);
    setPaused(true);
  };

  const resumeMatch = () => {
    pausedRef.current = false;
    setConfirmRestart(false);
    setPauseSettingsOpen(false);
    setPaused(false);
  };

  const startNewMatch = () => {
    if (match.status === "playing" && (!pausedRef.current || !confirmRestart)) return;
    roundEpoch.current++;
    resumeMatch();
    handledFinish.current = false;
    setLocalSaveStatus("idle");
    setXpClaimFeedback(null);
    setEntry("");
    setEntryError("");
    setPendingDarts([]);
    setMatch(createDartsMatch());
  };

  const recordDart = (dart: RecordedDart) => {
    if (onlineMode || pausedRef.current || match.status !== "playing" || match.turn !== "player")
      return;
    const nextDarts = [...pendingDarts, dart];
    setEntry("");
    setEntryError("");
    if (nextDarts.length < 3) {
      setPendingDarts(nextDarts);
      return;
    }
    const darts = nextDarts.map(({ score }) => score) as [number, number, number];
    const next = scoreDartsVisit(
      match,
      "player",
      darts.reduce((sum, value) => sum + value, 0),
      darts,
    );
    setPendingDarts([]);
    setMatch(next);
    if (next.status === "finished") finishMatch(next);
  };

  const submitDart = () => {
    if (!entry.trim()) {
      setEntryError("Gib den Punktwert eines einzelnen Dartwurfs ein.");
      scoreInputRef.current?.focus();
      return;
    }
    const score = Number(entry);
    if (!isValidDartScore(score)) {
      setEntryError("Gib einen erreichbaren Einzelwert ein: 0–60 oder Bull 25/50.");
      scoreInputRef.current?.focus();
      return;
    }
    recordDart({ score, label: `${score} Punkte · Tastatur` });
  };

  const active = match.status === "playing";
  const finishCandidate =
    gamePreferences.value.showHints && active && !paused && match.turn === "player"
      ? possibleDartsFinish(
          match.playerRemaining - pendingDarts.reduce((sum, dart) => sum + dart.score, 0),
        )
      : null;
  const finish =
    finishCandidate && finishCandidate.length <= 3 - pendingDarts.length ? finishCandidate : null;
  const playerAverage = averageDartsVisit(match.playerVisits);
  const aiAverage = averageDartsVisit(match.aiVisits);

  const finishOnlineMatch = useCallback(
    (playerWon: boolean) => {
      if (!playerWon) return;
      setXpClaimFeedback("checking");
      void claimDartsXp()
        .then((result) => setXpClaimFeedback(result.status))
        .catch(() => setXpClaimFeedback("failed"));
    },
    [claimDartsXp],
  );

  if (onlineMode) {
    return (
      <DartsOnlineDuel
        userId={userId}
        xpFeedback={xpClaimFeedback}
        onFinish={finishOnlineMatch}
        onExit={() => setOnlineMode(false)}
      />
    );
  }

  return (
    <main className="alo-darts-game w-full min-w-0 px-3 pb-10 pt-4 text-foreground sm:px-6 sm:pt-8">
      <nav className="mb-5">
        <Link
          to="/tools"
          search={{}}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Alo-Werkzeuge
        </Link>
      </nav>

      <section className="overflow-hidden rounded-3xl border border-border bg-card/70 shadow-sm">
        <div className="border-b border-border p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Alo · Minispiel
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Dart-Duell</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                301 Punkte, drei Pfeile pro Aufnahme, exakt auf null (Straight-out-Training).
              </p>
              <button
                type="button"
                onClick={() => setOnlineMode(true)}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Swords className="h-4 w-4" aria-hidden="true" /> 1v1 gegen echten Spieler
              </button>
            </div>
            {active ? (
              <button
                ref={pauseButtonRef}
                type="button"
                onClick={openPause}
                aria-haspopup="dialog"
                aria-controls="darts-pause-dialog"
                className="min-h-11 shrink-0 rounded-full bg-muted px-4 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Pause
              </button>
            ) : (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-muted text-foreground">
                <Target className="h-6 w-6" aria-hidden="true" />
              </span>
            )}
          </div>
          <div role="group" aria-label="Wurfmodus" className="mt-4 flex rounded-xl bg-muted p-1">
            {["Klassisch", "Fernwurf"].map((name, i) => (
              <button
                type="button"
                className="min-h-11 flex-1 rounded-lg text-sm font-semibold aria-pressed:bg-background aria-pressed:text-primary"
                key={name}
                aria-pressed={distance === Boolean(i)}
                disabled={
                  active && (paused || pendingDarts.length > 0 || match.playerVisits.length > 0)
                }
                onClick={() => {
                  setDistance(Boolean(i));
                  setEntry("");
                  setEntryError("");
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {distance
              ? "3 m Distanz · Bei weniger Kraft sinkt der Pfeil stärker."
              : "Figur verschieben und den Dart zur Scheibe ziehen."}{" "}
            Modus vor dem ersten Wurf wählen.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span>KI-Schnitt: ca. {profile.aiSkill} Punkte pro Aufnahme</span>
            <span>
              Bilanz auf diesem Gerät: {profile.wins}–{profile.losses}
            </span>
            <span>Admin-Training · +20 XP pro Sieg, höchstens alle 24 Stunden</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 p-3 sm:gap-3 sm:p-6">
          <ScoreCard
            label="Du"
            remaining={match.playerRemaining}
            average={playerAverage}
            visits={match.playerVisits.length}
            active={active && !paused && match.turn === "player"}
            icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
          />
          <ScoreCard
            label="Alo-KI"
            remaining={match.aiRemaining}
            average={aiAverage}
            visits={match.aiVisits.length}
            active={active && !paused && match.turn === "ai"}
            icon={<Bot className="h-5 w-5" aria-hidden="true" />}
          />
        </div>

        <div className="px-4 pb-5 sm:px-6 sm:pb-6">
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="rounded-2xl border border-border bg-background/50 p-4 text-sm"
          >
            {match.status === "finished" ? (
              <div className="flex items-start gap-3">
                <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {match.winner === "player" ? "Du hast gewonnen!" : "Die Alo-KI gewinnt."}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Die KI hat ihr Niveau für dein nächstes Match angepasst.
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {localSaveStatus === "saved" &&
                      "Deine persönliche Bilanz wurde auf diesem Gerät gespeichert."}
                    {localSaveStatus === "failed" &&
                      "Deine persönliche Bilanz konnte auf diesem Gerät nicht gespeichert werden."}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {match.winner === "player" &&
                      (xpClaimFeedback === "checking"
                        ? "Dein +20-XP-Bonus wird geprüft …"
                        : xpClaimFeedback === "awarded"
                          ? "20 XP wurden gutgeschrieben."
                          : xpClaimFeedback === "cooldown"
                            ? "Für einen Dart-Sieg wurden in den letzten 24 Stunden bereits XP gutgeschrieben."
                            : xpClaimFeedback === "unavailable"
                              ? "Der XP-Bonus ist vorbereitet; die serverseitige Funktion ist noch nicht aktiviert."
                              : xpClaimFeedback === "failed"
                                ? "Der XP-Bonus konnte nicht gutgeschrieben werden."
                                : "")}
                  </p>
                </div>
              </div>
            ) : paused ? (
              <p>Match pausiert. Dein Spielstand bleibt erhalten.</p>
            ) : match.turn === "ai" ? (
              <p>Die Alo-KI wirft …</p>
            ) : (
              <p>
                Du bist dran. Wurf {pendingDarts.length + 1} von 3:{" "}
                {distance
                  ? "Ziele mit dem Fadenkreuz und dosiere die Kraft."
                  : "Verschiebe deine Figur und zieh den Dart an der Wurfhand zur Scheibe."}
              </p>
            )}
            {match.lastVisit && (
              <p className="mt-2 text-xs text-muted-foreground">
                Letzte Aufnahme: {match.lastVisit.side === "player" ? "Du" : "KI"} warf{" "}
                {match.lastVisit.darts
                  ? ` ${match.lastVisit.darts.join(" + ")} = ${match.lastVisit.points}`
                  : ` ${match.lastVisit.points} Punkte`}
                {match.lastVisit.bust
                  ? " · Bust, der Punktestand bleibt gleich"
                  : ` · noch ${match.lastVisit.after}`}
              </p>
            )}
          </div>

          {active && !paused && match.turn === "player" ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.7fr)] lg:items-start">
              <div>
                {distance ? (
                  <DartsDistanceStage throws={pendingDarts} onThrow={recordDart} />
                ) : (
                  <>
                    {" "}
                    <DartsThrowStage throws={pendingDarts} onThrow={recordDart} />
                    <p className="mx-auto mt-2 max-w-[420px] text-center text-xs text-muted-foreground">
                      Jeder Wurf wird einzeln gewertet. Dein Wurfwinkel lenkt den Einschlag mit ab;
                      die Zielmarkierung zeigt den berechneten Treffer.
                    </p>
                  </>
                )}
              </div>
              <div>
                <p className="text-sm font-semibold">
                  Deine Aufnahme · {pendingDarts.length}/3 Würfe
                </p>
                <ol
                  aria-label="Treffer dieser Aufnahme"
                  aria-live="polite"
                  className="mt-2 grid grid-cols-3 gap-2"
                >
                  {Array.from({ length: 3 }, (_, index) => (
                    <li
                      key={index}
                      className="min-h-12 rounded-xl border border-border bg-background/60 px-2 py-2 text-center text-xs font-semibold tabular-nums"
                    >
                      {pendingDarts[index]?.label ?? `Wurf ${index + 1}`}
                    </li>
                  ))}
                </ol>
                {!distance && (
                  <>
                    {" "}
                    <button
                      type="button"
                      disabled={!pendingDarts.length}
                      onClick={() => setPendingDarts((current) => current.slice(0, -1))}
                      className="mt-2 min-h-10 rounded-xl border border-border px-3 text-sm font-medium transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Letzten Wurf zurücknehmen
                    </button>
                    <div className="mt-5 rounded-2xl border border-border bg-background/40 p-3">
                      <label htmlFor="darts-score" className="mb-2 block text-sm font-semibold">
                        Einzelwert per Tastatur
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          ref={scoreInputRef}
                          id="darts-score"
                          type="number"
                          min={0}
                          max={60}
                          step={1}
                          inputMode="numeric"
                          value={entry}
                          onChange={(event) => setEntry(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") submitDart();
                          }}
                          aria-invalid={Boolean(entryError)}
                          aria-describedby={entryError ? "darts-score-error" : "darts-score-help"}
                          className="min-h-12 w-full rounded-xl border border-border bg-background px-4 text-base tabular-nums outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 sm:flex-1"
                          placeholder="0–60, Bull 25/50"
                        />
                        <button
                          type="button"
                          onClick={submitDart}
                          className="min-h-12 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                        >
                          Wurf eintragen
                        </button>
                      </div>
                      <p id="darts-score-help" className="mt-2 text-xs text-muted-foreground">
                        Für Tastatur und Screenreader: Punktwert eines einzelnen Pfeils eingeben.
                      </p>
                      {entryError && (
                        <p
                          id="darts-score-error"
                          className="mt-2 text-sm text-destructive"
                          role="alert"
                        >
                          {entryError}
                        </p>
                      )}
                    </div>
                  </>
                )}
                {finish && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Möglicher Finish: {finish.join(" + ")}.
                  </p>
                )}
              </div>
            </div>
          ) : !active ? (
            <button
              type="button"
              onClick={startNewMatch}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold transition hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Neues Match
            </button>
          ) : null}

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Die KI passt sich an deine Aufnahmen und Siege/Niederlagen an. Ihr Lernstand bleibt nur
            auf diesem Gerät gespeichert, sofern lokaler Speicher verfügbar ist. Alo sendet keine
            Matchdaten an externe Dienste. Ein Spieler-Sieg kann einmal in 24 Stunden 20 XP
            auslösen; der Claim wird serverseitig admin-geschützt. Die vorbereitete Migration bleibt
            im Repository und muss für Live-XP separat eingerichtet werden.
          </p>
        </div>
      </section>
      <dialog
        ref={pauseDialogRef}
        id="darts-pause-dialog"
        aria-labelledby="darts-pause-title"
        onCancel={(event) => {
          event.preventDefault();
          if (pauseSettingsOpen) closePauseSettings();
          else if (confirmRestart) setConfirmRestart(false);
          else resumeMatch();
        }}
        data-reduced-menu-motion={gamePreferences.value.reduceMenuMotion}
        className="alo-native-game-pause m-0 h-dvh max-h-dvh w-full max-w-none overflow-y-auto bg-background p-4 text-foreground backdrop:bg-black/80 sm:p-6"
      >
        {pauseSettingsOpen ? (
          <>
            <header className="mb-5 flex items-center gap-3">
              <button
                ref={settingsBackRef}
                type="button"
                onClick={closePauseSettings}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-muted"
                aria-label="Zurück zum Pausenmenü"
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
              <h2 id="darts-pause-title" className="text-xl font-semibold">
                Einstellungen
              </h2>
            </header>
            <GameMenuPreferencesPanel game="darts" {...gamePreferences} />
          </>
        ) : (
          <>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground">
              ALO DARTS · 301
            </p>
            <h2 id="darts-pause-title" className="mt-1 text-2xl font-bold tracking-tight">
              {confirmRestart ? "Match neu starten?" : "Match pausiert"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {confirmRestart
                ? "Die laufende Runde wird verworfen. Deine bisherige persönliche Bilanz bleibt erhalten."
                : "Der nächste Wurf wartet, bis du fortsetzt."}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted p-3">
                <dt className="text-xs text-muted-foreground">Du · Rest</dt>
                <dd className="text-2xl font-bold tabular-nums">{match.playerRemaining}</dd>
              </div>
              <div className="rounded-xl bg-muted p-3">
                <dt className="text-xs text-muted-foreground">KI · Rest</dt>
                <dd className="text-2xl font-bold tabular-nums">{match.aiRemaining}</dd>
              </div>
            </dl>
            <div className="mt-5 grid gap-2">
              {confirmRestart ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="min-h-12 rounded-full bg-foreground px-4 font-semibold text-background"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={startNewMatch}
                    className="min-h-12 rounded-full border border-border px-4 font-semibold"
                  >
                    Neu starten
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={resumeMatch}
                    className="min-h-12 rounded-full bg-foreground px-4 font-semibold text-background"
                  >
                    Fortsetzen
                  </button>
                  <button
                    ref={settingsButtonRef}
                    type="button"
                    onClick={() => setPauseSettingsOpen(true)}
                    className="min-h-12 rounded-full border border-border px-4 font-semibold"
                  >
                    Einstellungen
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(true)}
                    className="min-h-12 rounded-full border border-border px-4 font-semibold"
                  >
                    Neu starten …
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </main>
  );
}

function ScoreCard({
  label,
  remaining,
  average,
  visits,
  active,
  icon,
}: {
  label: string;
  remaining: number;
  average: number;
  visits: number;
  active: boolean;
  icon: ReactNode;
}) {
  return (
    <section
      aria-label={`${label}: ${remaining} Punkte verbleibend`}
      className={`min-w-0 rounded-2xl border p-3 transition sm:p-4 ${
        active ? "border-primary/50 bg-primary/5 shadow-sm" : "border-border bg-background/40"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className="text-primary">{icon}</span>
          {label}
        </span>
        {active && (
          <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
            Am Zug
          </span>
        )}
      </div>
      <p className="mt-2 text-4xl font-bold tabular-nums tracking-tight sm:text-6xl">{remaining}</p>
      <progress
        className="mt-2 block h-1.5 w-full accent-foreground"
        max={DARTS_START_SCORE}
        value={DARTS_START_SCORE - remaining}
        aria-label={`${label}: erzielte Punkte bis zum Ziel`}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        {visits} Aufnahmen · Ø {formatDecimal(average)} Punkte
      </p>
    </section>
  );
}
