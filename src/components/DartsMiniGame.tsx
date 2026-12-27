import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Bot, RotateCcw, Target, Trophy, UserRound } from "lucide-react";
import {
  averageDartsVisit,
  createDartsMatch,
  finishDartsProfile,
  readDartsProfile,
  sampleAiDarts,
  saveDartsProfile,
  scoreDartsVisit,
  type DartsMatch,
  type DartsProfile,
} from "@/lib/darts-match";
import { claimDartsMatchXp } from "@/lib/darts-xp.functions";

type Props = { userId: string };
type LocalSaveStatus = "idle" | "saved" | "failed";
type RewardStatus = "idle" | "saving" | "saved" | "failed" | "limit";
const DARTS_XP_REWARD = 20;

export function DartsMiniGame({ userId }: Props) {
  const [profile, setProfile] = useState<DartsProfile>(() => readDartsProfile(userId));
  const [match, setMatch] = useState<DartsMatch>(() => createDartsMatch());
  const [entry, setEntry] = useState("");
  const [entryError, setEntryError] = useState("");
  const [localSaveStatus, setLocalSaveStatus] = useState<LocalSaveStatus>("idle");
  const [rewardStatus, setRewardStatus] = useState<RewardStatus>("idle");
  const handledFinish = useRef(false);
  const scoreInputRef = useRef<HTMLInputElement>(null);

  const awardWinXp = useCallback(async () => {
    setRewardStatus("saving");
    try {
      const result = await claimDartsMatchXp();
      setRewardStatus(result.status === "awarded" ? "saved" : "limit");
    } catch {
      setRewardStatus("failed");
    }
  }, []);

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
      if (playerWon) void awardWinXp();
    },
    [awardWinXp, profile, userId],
  );

  useEffect(() => {
    if (match.status !== "playing" || match.turn !== "ai") return;
    const timer = window.setTimeout(() => {
      const darts = sampleAiDarts(profile.aiSkill);
      const points = darts.reduce((sum, value) => sum + value, 0);
      const next = scoreDartsVisit(match, "ai", points, darts);
      setMatch(next);
      if (next.status === "finished") finishMatch(next);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [finishMatch, match, profile.aiSkill]);

  const startNewMatch = () => {
    handledFinish.current = false;
    setLocalSaveStatus("idle");
    setRewardStatus("idle");
    setEntry("");
    setEntryError("");
    setMatch(createDartsMatch());
  };

  const submitVisit = () => {
    const points = Number(entry);
    if (!entry.trim() || !Number.isInteger(points) || points < 0 || points > 180) {
      setEntryError("Gib eine ganze Zahl zwischen 0 und 180 ein.");
      scoreInputRef.current?.focus();
      return;
    }
    if (match.status !== "playing" || match.turn !== "player") return;
    const next = scoreDartsVisit(match, "player", points);
    setMatch(next);
    setEntry("");
    setEntryError("");
    if (next.status === "finished") finishMatch(next);
  };

  const active = match.status === "playing";
  const playerAverage = averageDartsVisit(match.playerVisits);
  const aiAverage = averageDartsVisit(match.aiVisits);

  return (
    <main className="mx-auto w-full max-w-3xl px-3 pb-10 pt-4 text-foreground sm:px-6 sm:pt-8">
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
        <div className="border-b border-border/70 bg-gradient-to-br from-cyan-400/10 via-transparent to-blue-500/10 p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Alo · Minispiel
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Dart-Duell</h1>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                301 Punkte, drei Pfeile pro Aufnahme, exakt auf null. Wer zuerst ausmacht, gewinnt.
              </p>
            </div>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <Target className="h-6 w-6" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span>KI-Schnitt: ca. {profile.aiSkill} Punkte pro Aufnahme</span>
            <span>
              Bilanz auf diesem Gerät: {profile.wins}–{profile.losses}
            </span>
            <span>Admin-Test · +{DARTS_XP_REWARD} XP pro Sieg · höchstens 1× in 24 Stunden</span>
          </div>
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6">
          <ScoreCard
            label="Du"
            remaining={match.playerRemaining}
            average={playerAverage}
            visits={match.playerVisits.length}
            active={active && match.turn === "player"}
            icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
          />
          <ScoreCard
            label="Alo-KI"
            remaining={match.aiRemaining}
            average={aiAverage}
            visits={match.aiVisits.length}
            active={active && match.turn === "ai"}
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
                  {match.winner === "player" && (
                    <p className="mt-1 font-semibold text-primary">
                      {rewardStatus === "saving" && "Sieg gemeldet · XP werden gespeichert …"}
                      {rewardStatus === "saved" && `+${DARTS_XP_REWARD} XP gutgeschrieben`}
                      {rewardStatus === "limit" &&
                        "Der 24-Stunden-XP-Bonus für dieses Admin-Konto wurde bereits eingesammelt."}
                      {rewardStatus === "failed" &&
                        "Sieg gemeldet · der XP-Status konnte nicht bestätigt werden."}
                    </p>
                  )}
                  {match.winner === "ai" && (
                    <p className="mt-1 text-muted-foreground">Dieses Match gibt keine XP.</p>
                  )}
                </div>
              </div>
            ) : match.turn === "ai" ? (
              <p>Die Alo-KI wirft …</p>
            ) : (
              <p>Du bist dran. Trage die Gesamtpunkte deiner drei Pfeile ein.</p>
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

          {active && match.turn === "player" ? (
            <div className="mt-4">
              <label htmlFor="darts-score" className="mb-2 block text-sm font-semibold">
                Deine Punkte (0–180)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={scoreInputRef}
                  id="darts-score"
                  type="number"
                  min={0}
                  max={180}
                  step={1}
                  inputMode="numeric"
                  value={entry}
                  onChange={(event) => setEntry(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submitVisit();
                  }}
                  aria-invalid={Boolean(entryError)}
                  aria-describedby={entryError ? "darts-score-error" : undefined}
                  className="min-h-12 w-full rounded-xl border border-border bg-background px-4 text-base tabular-nums outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 sm:flex-1"
                  placeholder="z. B. 85"
                />
                <button
                  type="button"
                  onClick={submitVisit}
                  className="min-h-12 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  Aufnahme eintragen
                </button>
              </div>
              {entryError && (
                <p id="darts-score-error" className="mt-2 text-sm text-destructive" role="alert">
                  {entryError}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2" aria-label="Schnellwerte für den Wurf">
                {[20, 40, 60, 100, 140, 180].map((points) => (
                  <button
                    key={points}
                    type="button"
                    onClick={() => {
                      setEntry(String(points));
                      setEntryError("");
                    }}
                    className="min-h-11 min-w-11 rounded-xl border border-border bg-background/60 px-3 text-sm font-medium tabular-nums transition hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={`${points} Punkte auswählen`}
                  >
                    {points}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={startNewMatch}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background/60 px-4 text-sm font-semibold transition hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {match.status === "finished" ? "Neues Match" : "Match zurücksetzen"}
            </button>
          )}

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Die KI passt sich an deine Aufnahmen und Siege/Niederlagen an. Ihr Lernstand bleibt nur
            auf diesem Gerät gespeichert, sofern lokaler Speicher verfügbar ist. Alo sendet keine
            Matchdaten an externe Dienste. Admin-Test: Der Server prüft Adminrolle und 24-Stunden-
            Abstand, aber nicht unabhängig, ob ein vom Client gemeldeter Sieg tatsächlich
            stattgefunden hat.
          </p>
        </div>
      </section>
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
      className={`rounded-2xl border p-4 transition ${
        active ? "border-primary/50 bg-primary/5 shadow-sm" : "border-border bg-background/40"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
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
      <p className="mt-3 text-5xl font-bold tabular-nums tracking-tight sm:text-6xl">{remaining}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        {visits} Aufnahmen · Ø {average.toFixed(1)} Punkte
      </p>
    </section>
  );
}
