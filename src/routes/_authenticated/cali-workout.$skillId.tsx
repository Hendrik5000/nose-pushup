import { TrainingPathArt } from "@/components/TrainingPathArt";
import { DesignView } from "@/components/DesignView";
/**
 * Dedicated Calisthenics Workout Screen
 * - Sets × Reps or Hold-Time tracking
 * - Rest timer between sets (90 s default, adjustable)
 * - RPE (Rate of Perceived Exertion) after each set
 * - Saves each set as a separate workout entry; best in set shown in progression
 */
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { forgetCachedReads } from "@/lib/cached-read";
import { allSkills } from "@/lib/calisthenics";
import type { CaliSkill } from "@/lib/calisthenics";
import { feedbackRep, feedbackSuccess } from "@/lib/feedback";
import { AloHomeLink } from "@/components/AloHomeLink";
import { SportPageIntro, SportSectionLabel } from "@/components/SportPageIntro";
import { ArrowLeft, Check, Timer } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cali-workout/$skillId")({
  head: ({ params }) => ({
    meta: [{ title: `${params.skillId} — Cali Workout` }],
  }),
  component: CaliWorkoutScreen,
});

type SetRecord = {
  count: number; // reps or seconds
  rpe: number; // 1–10
};

const DEFAULT_REST_S = 90;
const RPE_LABELS: Record<number, string> = {
  1: "Sehr leicht",
  2: "Leicht",
  3: "Moderat",
  4: "Etwas schwer",
  5: "Schwer",
  6: "Schwer+",
  7: "Sehr schwer",
  8: "Extrem",
  9: "Maximal",
  10: "Total failure",
};

function formatSec(s: number): string {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${r.toString().padStart(2, "0")}` : `${r}s`;
}

function CaliWorkoutScreen() {
  const { skillId } = useParams({ from: "/_authenticated/cali-workout/$skillId" });
  const navigate = useNavigate();

  const skill: CaliSkill | undefined = allSkills().find((s) => s.id === skillId);

  const [userId, setUserId] = useState<string | null>(null);
  const [prevBest, setPrevBest] = useState(0);

  // Workout state
  const [phase, setPhase] = useState<"idle" | "active" | "resting" | "rpe" | "done">("idle");
  const [sets, setSets] = useState<SetRecord[]>([]);
  const [currentCount, setCurrentCount] = useState(0);
  const [rpe, setRpe] = useState(5);
  const [restSecs, setRestSecs] = useState(DEFAULT_REST_S);
  const [restRemaining, setRestRemaining] = useState(DEFAULT_REST_S);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Timer for holds (seconds-based skills)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isHold = skill?.unit === "seconds";

  // Load user + personal best
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      setUserId(u.user.id);
      const { data: p } = await supabase
        .from("profiles")
        .select("personal_bests")
        .eq("id", u.user.id)
        .maybeSingle();
      if (p) {
        const pb = (p as { personal_bests: Record<string, number> | null }).personal_bests ?? {};
        setPrevBest(pb[skillId] ?? 0);
      }
    })();
  }, [skillId]);

  // Active hold timer
  useEffect(() => {
    if (phase === "active" && isHold) {
      intervalRef.current = setInterval(() => {
        setCurrentCount((c) => {
          feedbackRep(c + 1);
          return c + 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [phase, isHold]);

  // Rest countdown
  useEffect(() => {
    if (phase !== "resting") return;
    const id = setInterval(() => {
      setRestRemaining((r) => {
        if (r <= 1) {
          clearInterval(id);
          setPhase("idle");
          return restSecs;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, restSecs]);

  const startSet = useCallback(() => {
    setCurrentCount(0);
    setPhase("active");
  }, []);

  const stopSet = useCallback(() => {
    if (phase !== "active") return;
    setPhase("rpe");
  }, [phase]);

  const addRep = useCallback(() => {
    if (phase !== "active" || isHold) return;
    feedbackRep(currentCount + 1);
    setCurrentCount((c) => c + 1);
  }, [phase, isHold, currentCount]);

  const confirmRpe = useCallback(() => {
    const record: SetRecord = { count: currentCount, rpe };
    setSets((prev) => [...prev, record]);
    setCurrentCount(0);
    setRpe(5);
    setPhase("resting");
    setRestRemaining(restSecs);
  }, [currentCount, rpe, restSecs]);

  const skipRest = () => {
    setRestRemaining(0);
    setPhase("idle");
  };

  const finishWorkout = async () => {
    if (!userId || sets.length === 0 || !skill) return;
    setSaving(true);

    // Save each set as a separate workout row
    const bestSet = Math.max(...sets.map((s) => s.count));
    const inserts = sets.map((s) => ({
      user_id: userId,
      exercise_id: skillId,
      count: s.count,
      duration_ms: isHold ? s.count * 1000 : 0,
    }));

    const { error } = await supabase.from("workouts").insert(inserts);
    if (!error) forgetCachedReads("alo-home-");
    if (!error) {
      feedbackSuccess();
      // Client-side PB update
      if (bestSet > prevBest) {
        await (
          supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>
        )("update_personal_best", {
          p_user_id: userId,
          p_exercise_id: skillId,
          p_count: bestSet,
        });
        setPrevBest(bestSet);
        setSavedMsg(`🏆 Neuer Bestwert: ${bestSet}${isHold ? " Sek." : " Wdh."}`);
      } else {
        setSavedMsg(`${sets.length} ${sets.length === 1 ? "Satz" : "Sätze"} gespeichert ✓`);
      }
      setPhase("done");
    } else {
      setSavedMsg("Fehler beim Speichern — bitte erneut versuchen.");
    }
    setSaving(false);
  };

  if (!skill) {
    return (
      <>
        <DesignView variant="sport">
          <main
            data-studio-detail="missing-skill"
            className="s3-cali-session sport-only mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col items-center justify-center gap-5 px-6 py-10 text-center"
          >
            <TrainingPathArt />
            <SportPageIntro
              eyebrow="CALISTHENICS · SKILL SESSION"
              title="Skill nicht gefunden"
              description="Dieser Trainingspfad ist nicht mehr verfügbar. Kehre zum Skill Tree zurück, um eine andere Progression auszuwählen."
            />
            <AloHomeLink />
            <button
              onClick={() => navigate({ to: "/calisthenics" })}
              className="rounded-2xl bg-primary px-6 py-4 text-sm font-bold text-primary-foreground"
            >
              Zurück zum Skill Tree
            </button>
          </main>
        </DesignView>
        <DesignView variant="classic">
          <main
            data-studio-detail="missing-skill"
            className="s3-cali-session classic-only flex min-h-[100dvh] items-center justify-center flex-col gap-4 text-sm text-muted-foreground p-6 text-center"
          >
            <TrainingPathArt />
            <h1>Skill nicht gefunden.</h1>
            <p>Wähle einen anderen Trainingspfad aus.</p>
            <button onClick={() => navigate({ to: "/calisthenics" })} className="font-semibold">
              Zurück zu Calisthenics
            </button>
            <AloHomeLink />
          </main>
        </DesignView>
      </>
    );
  }

  return (
    <>
      <DesignView variant="sport">
        <main className="s3-cali-session sport-only mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col gap-6 px-5 py-6 pb-10 sm:px-8">
          <SportPageIntro
            eyebrow="CALISTHENICS · SKILL SESSION"
            title={skill.name}
            description={skill.tip}
          >
            <AloHomeLink />
            <Link to="/calisthenics" className="sport-back-link inline-flex items-center gap-2">
              <ArrowLeft size={16} /> Skill-Pfad
            </Link>
          </SportPageIntro>
          <section className="grid gap-3 sm:grid-cols-3">
            <StatCell label="Abgeschlossene Sätze" value={sets.length.toString()} />
            <StatCell
              label="Persönlicher Bestwert"
              value={prevBest > 0 ? prevBest.toString() : "—"}
              unit={isHold ? "Sek." : ""}
            />
            <StatCell
              label="Bester Satz"
              value={sets.length > 0 ? Math.max(...sets.map((s) => s.count)).toString() : "—"}
              unit={isHold ? "Sek." : ""}
            />
          </section>
          <div className="sport-focus-card flex flex-1 flex-col gap-4">
            {phase === "done" && (
              <section className="flex flex-1 flex-col items-center justify-center gap-5 rounded-[2rem] border border-primary/25 bg-card/70 p-8 text-center">
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <Check size={34} />
                </span>
                <SportSectionLabel number="04">Session gespeichert</SportSectionLabel>
                <div>
                  <p className="text-xl font-bold">{savedMsg}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {sets.length} {sets.length === 1 ? "Satz" : "Sätze"} · Ø{" "}
                    {Math.round(sets.reduce((a, s) => a + s.count, 0) / sets.length)}
                    {isHold ? " Sek." : " Wdh."}
                  </p>
                </div>
                <button
                  onClick={() => navigate({ to: "/calisthenics" })}
                  className="w-full max-w-sm rounded-2xl bg-primary px-6 py-4 text-sm font-bold text-primary-foreground"
                >
                  Zurück zum Skill Tree
                </button>
              </section>
            )}
            {phase === "rpe" && (
              <section className="flex flex-1 flex-col rounded-[2rem] border border-border bg-card/65 p-6 sm:p-8">
                <SportSectionLabel number="02">Belastung bewerten</SportSectionLabel>
                <div className="mt-4 text-center">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    Satz {sets.length + 1} abgeschlossen
                  </p>
                  <p className="mt-2 font-display text-7xl font-bold tabular-nums">
                    {currentCount}
                    <span className="ml-2 text-xl font-semibold text-muted-foreground">
                      {isHold ? "Sek." : "Wdh."}
                    </span>
                  </p>
                </div>
                <p className="mt-7 text-center text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
                  RPE — wie schwer war der Satz?
                </p>
                <div className="fit-rpe mt-3 grid grid-cols-5 gap-2">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
                    <button
                      key={v}
                      aria-pressed={rpe === v}
                      aria-label={`${v} · ${RPE_LABELS[v]}`}
                      onClick={() => setRpe(v)}
                      className={`min-h-12 rounded-xl text-sm font-bold transition ${rpe === v ? "scale-105 bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:bg-secondary/70"}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-center text-sm text-muted-foreground">{RPE_LABELS[rpe]}</p>
                <button
                  onClick={confirmRpe}
                  className="mt-auto w-full rounded-2xl bg-primary py-4 text-sm font-bold text-primary-foreground"
                >
                  Bestätigen · Pause starten
                </button>
              </section>
            )}
            {phase === "resting" && (
              <section className="flex flex-1 flex-col items-center justify-center gap-5 rounded-[2rem] border border-border bg-card/65 p-8 text-center">
                <SportSectionLabel number="03">Erholung zwischen den Sätzen</SportSectionLabel>
                <div
                  className="relative flex h-44 w-44 items-center justify-center rounded-full border-4 border-primary/30"
                  style={{
                    background: `conic-gradient(var(--primary) ${(restRemaining / restSecs) * 360}deg, transparent 0deg)`,
                  }}
                >
                  <div className="flex h-36 w-36 items-center justify-center rounded-full bg-background">
                    <span className="font-display text-4xl font-bold tabular-nums">
                      {formatSec(restRemaining)}
                    </span>
                  </div>
                </div>
                <div className="fit-rest flex items-center gap-3">
                  <button
                    disabled={restSecs <= 30}
                    onClick={() => setRestSecs((s) => Math.max(30, s - 15))}
                    className="rounded-xl bg-secondary px-4 py-2 text-sm font-semibold"
                  >
                    −15s
                  </button>
                  <span className="text-xs text-muted-foreground">Pause {formatSec(restSecs)}</span>
                  <button
                    disabled={restSecs >= 300}
                    onClick={() => setRestSecs((s) => Math.min(300, s + 15))}
                    className="rounded-xl bg-secondary px-4 py-2 text-sm font-semibold"
                  >
                    +15s
                  </button>
                </div>
                <button
                  onClick={skipRest}
                  className="text-sm font-semibold text-primary underline underline-offset-4"
                >
                  Pause überspringen
                </button>
              </section>
            )}
            {(phase === "idle" || phase === "active") && (
              <section
                className="sport-workout-stage flex flex-1 flex-col items-center justify-center rounded-[2rem] border border-primary/20 bg-card/70 p-6 text-center select-none sm:min-h-[28rem]"
                onPointerDown={!isHold && phase === "active" ? addRep : undefined}
              >
                <SportSectionLabel number="01">
                  {phase === "idle"
                    ? `Satz ${sets.length + 1}`
                    : isHold
                      ? "Halteposition"
                      : "Wiederholungen erfassen"}
                </SportSectionLabel>
                <span className="s3-count mt-6 font-display text-[8rem] font-bold leading-none tabular-nums sm:text-[10rem]">
                  {currentCount}
                </span>
                <span className="mt-3 text-sm text-muted-foreground">
                  {phase === "active"
                    ? isHold
                      ? "Sekunden · halte stabil"
                      : "Tippe · jede Wiederholung zählt"
                    : "Bereit für deinen nächsten Satz"}
                </span>
              </section>
            )}
          </div>
          <section className="space-y-3">
            {phase === "idle" && (
              <>
                <button
                  onClick={startSet}
                  className="w-full rounded-2xl bg-primary py-4 text-base font-bold text-primary-foreground"
                >
                  {sets.length === 0 ? "Ersten Satz starten" : "Nächsten Satz starten"}
                </button>
                {sets.length > 0 && (
                  <button
                    onClick={finishWorkout}
                    disabled={saving}
                    className="w-full rounded-2xl border border-border bg-secondary py-3 text-sm font-semibold disabled:opacity-50"
                  >
                    {saving
                      ? "Speichere …"
                      : `Training beenden (${sets.length} ${sets.length === 1 ? "Satz" : "Sätze"})`}
                  </button>
                )}
              </>
            )}
            {phase === "active" && (
              <button
                onClick={stopSet}
                className="w-full rounded-2xl border border-destructive/60 bg-destructive/10 py-4 text-sm font-bold text-destructive"
              >
                {isHold ? "Halten beenden" : "Satz beenden"}
              </button>
            )}
          </section>
          {sets.length > 0 && phase !== "done" && (
            <section className="rounded-3xl border border-border bg-card/55 p-5">
              <SportSectionLabel number="05">Abgeschlossene Sätze</SportSectionLabel>
              <div className="mt-3 space-y-2">
                {sets.map((set, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-2xl bg-secondary/40 px-4 py-3"
                  >
                    <span className="text-sm text-muted-foreground">Satz {i + 1}</span>
                    <span className="flex items-center gap-4 text-sm">
                      <b className="tabular-nums">
                        {set.count} {isHold ? "Sek." : "Wdh."}
                      </b>
                      <span className="text-xs text-muted-foreground">RPE {set.rpe}</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="s3-cali-session classic-only mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pt-6 pb-10">
          <h1 className="sr-only">Training: {skill.name}</h1>
          {/* Header */}
          <header className="flex items-center justify-between gap-1">
            <Link
              to="/calisthenics"
              className="text-xs uppercase tracking-[0.25em] text-muted-foreground hover:text-foreground transition"
            >
              ← Cali
            </Link>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className="text-2xl">{skill.icon}</span>
              {skill.name}
            </span>
            <AloHomeLink className="px-2 text-[10px]" />
          </header>

          {/* Tip card */}
          <div className="mt-4 rounded-2xl border border-border bg-card/50 px-4 py-3 text-xs text-muted-foreground leading-relaxed backdrop-blur">
            💡 <span className="font-medium text-foreground">Tipp:</span> {skill.tip}
          </div>

          {/* Stats row */}
          <div className="mt-4 grid grid-cols-3 gap-3">
            <StatCell label="Sätze" value={sets.length.toString()} />
            <StatCell
              label="Bestwert"
              value={prevBest > 0 ? prevBest.toString() : "—"}
              unit={isHold ? "Sek." : ""}
            />
            <StatCell
              label="Bester Satz"
              value={sets.length > 0 ? Math.max(...sets.map((s) => s.count)).toString() : "—"}
              unit={isHold ? "Sek." : ""}
            />
          </div>

          {/* Main area */}
          <div className="mt-4 flex flex-1 flex-col">
            {/* DONE */}
            {phase === "done" && (
              <div className="flex flex-1 flex-col items-center justify-center gap-6 rounded-[2rem] border border-border bg-card/60 p-8 text-center backdrop-blur">
                <span className="text-6xl">🎯</span>
                <div>
                  <p className="text-lg font-bold">{savedMsg}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {sets.length} {sets.length === 1 ? "Satz" : "Sätze"} · Ø{" "}
                    {Math.round(sets.reduce((a, s) => a + s.count, 0) / sets.length)}
                    {isHold ? " Sek." : " Wdh."}
                  </p>
                </div>
                <button
                  onClick={() => navigate({ to: "/calisthenics" })}
                  className="rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-primary-foreground"
                >
                  Zurück zum Skill Tree
                </button>
              </div>
            )}

            {/* RPE input */}
            {phase === "rpe" && (
              <div className="flex flex-1 flex-col rounded-[2rem] border border-border bg-card/60 p-6 backdrop-blur">
                <div className="text-center">
                  <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                    Satz {sets.length + 1} abgeschlossen
                  </p>
                  <p className="mt-2 text-5xl font-bold tabular-nums">
                    {currentCount}
                    {isHold ? (
                      <span className="text-2xl font-normal ml-1 text-muted-foreground">Sek.</span>
                    ) : (
                      ""
                    )}
                  </p>
                </div>
                <div className="mt-6 flex-1 flex flex-col gap-3">
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground text-center">
                    RPE — Wie schwer war der Satz?
                  </p>
                  <div className="fit-rpe grid grid-cols-5 gap-1">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
                      <button
                        key={v}
                        aria-pressed={rpe === v}
                        aria-label={`${v} · ${RPE_LABELS[v]}`}
                        onClick={() => setRpe(v)}
                        className={`h-9 w-9 rounded-xl text-sm font-bold transition ${
                          rpe === v
                            ? "bg-primary text-primary-foreground scale-110"
                            : "bg-secondary text-muted-foreground hover:bg-secondary/70"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <p className="text-center text-sm text-muted-foreground">{RPE_LABELS[rpe]}</p>
                </div>
                <button
                  onClick={confirmRpe}
                  className="mt-4 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-primary-foreground"
                >
                  Bestätigen → Pause
                </button>
              </div>
            )}

            {/* Rest timer */}
            {phase === "resting" && (
              <div className="flex flex-1 flex-col items-center justify-center rounded-[2rem] border border-border bg-card/60 p-8 text-center backdrop-blur gap-4">
                <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Pause</p>
                <div
                  className="relative flex h-32 w-32 items-center justify-center rounded-full border-4 border-primary/30"
                  style={{
                    background: `conic-gradient(var(--primary) ${(restRemaining / restSecs) * 360}deg, transparent 0deg)`,
                  }}
                >
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-background">
                    <span className="text-3xl font-bold tabular-nums">
                      {formatSec(restRemaining)}
                    </span>
                  </div>
                </div>
                <div className="fit-rest flex items-center gap-3">
                  <button
                    disabled={restSecs <= 30}
                    onClick={() => setRestSecs((s) => Math.max(30, s - 15))}
                    className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium"
                  >
                    −15s
                  </button>
                  <span className="text-xs text-muted-foreground">
                    Pausenlänge: {formatSec(restSecs)}
                  </span>
                  <button
                    disabled={restSecs >= 300}
                    onClick={() => setRestSecs((s) => Math.min(300, s + 15))}
                    className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium"
                  >
                    +15s
                  </button>
                </div>
                <button onClick={skipRest} className="text-xs text-primary underline">
                  Pause überspringen
                </button>
              </div>
            )}

            {/* Idle / Active */}
            {(phase === "idle" || phase === "active") && (
              <div
                className="flex flex-1 flex-col items-center justify-center rounded-[2rem] border border-border bg-card/60 backdrop-blur select-none"
                onPointerDown={!isHold && phase === "active" ? addRep : undefined}
              >
                {/* Count display */}
                <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-2">
                  {phase === "idle"
                    ? `Satz ${sets.length + 1}`
                    : isHold
                      ? "Halten…"
                      : "Tippe auf die Fläche"}
                </p>
                <span className="s3-count font-display text-[7rem] leading-none font-bold tabular-nums text-foreground">
                  {currentCount}
                </span>
                {isHold && phase === "active" && (
                  <p className="mt-2 text-sm text-muted-foreground animate-pulse">Sekunden</p>
                )}
                {!isHold && phase === "active" && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Tippe · jede Wiederholung zählt
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="mt-4 space-y-2">
            {phase === "idle" && (
              <>
                <button
                  onClick={startSet}
                  className="w-full rounded-xl bg-primary py-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.98]"
                >
                  {sets.length === 0 ? "Ersten Satz starten" : "Nächsten Satz starten"}
                </button>
                {sets.length > 0 && (
                  <button
                    onClick={finishWorkout}
                    disabled={saving}
                    className="w-full rounded-xl border border-border bg-secondary py-3 text-sm font-medium text-secondary-foreground transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {saving
                      ? "Speichere…"
                      : `Training beenden (${sets.length} ${sets.length === 1 ? "Satz" : "Sätze"})`}
                  </button>
                )}
              </>
            )}
            {phase === "active" && (
              <button
                onClick={stopSet}
                className="w-full rounded-xl border border-destructive/60 bg-destructive/10 py-4 text-sm font-semibold text-destructive transition active:scale-[0.98]"
              >
                {isHold ? "Stopp" : "Satz beenden"}
              </button>
            )}
          </div>

          {/* Completed sets summary */}
          {sets.length > 0 && phase !== "done" && (
            <div data-studio-detail="finished-sets" className="mt-4 space-y-1.5">
              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Abgeschlossene Sätze
              </p>
              {sets.map((s, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl bg-secondary/40 px-3 py-2 text-sm"
                >
                  <span className="text-muted-foreground">Satz {i + 1}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold tabular-nums">
                      {s.count}
                      {isHold ? " Sek." : " Wdh."}
                    </span>
                    <span className="text-[10px] text-muted-foreground">RPE {s.rpe}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </DesignView>
    </>
  );
}

function StatCell({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/50 px-3 py-3 backdrop-blur text-center">
      <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 flex items-baseline justify-center gap-1">
        <span className="text-xl font-semibold tabular-nums text-foreground">{value}</span>
        {unit && <span className="text-[10px] text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}
