import { WorkoutResult, type WorkoutResultValues } from "@/components/training/WorkoutResult";
import { ExerciseFigure, hasFigure } from "@/components/training/ExerciseFigure";
import { TrainingPathArt } from "@/components/TrainingPathArt";
import {
  adjustManualCount,
  formatWorkoutCount,
  manualWorkoutInput,
  parseManualCount,
  workoutBest,
  workoutCountUnit,
} from "@/lib/workout-ui";
import {
  finalizeWorkoutSave,
  captureWorkoutDraft,
  clearPendingWorkoutSaveContext,
  nextWorkoutContextGeneration,
  pendingWorkoutSaveCache,
  resolvePendingWorkoutSaveIdentity,
  unplannedWorkoutDraftKey,
  workoutSaveIdentityLookupKey,
  workoutContextKey,
  workoutContextToken,
} from "@/lib/workout-save";
import { EffortPanel } from "@/components/training/EffortPanel";
import { exerciseTone } from "@/components/training/ExerciseStage";
import { SetList } from "@/components/training/SetList";
import "@/components/training/training-session.css";
import { useAwake } from "@/hooks/useAwake";
import { GhostTrack } from "@/components/training/GhostTrack";
import { WorkoutRing } from "@/components/training/WorkoutRing";
import { celebrate } from "@/lib/alo-alive";
import { createFileRoute, Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { AloHomeLink } from "@/components/AloHomeLink";
import { ChevronLeft, Minus, Pencil, Plus } from "lucide-react";
import { useExerciseEngine, ensureMotionPermission } from "@/hooks/useExerciseEngine";
import { useCameraDetection, type RepQuality } from "@/hooks/useCameraDetection";
import { feedbackRep, feedbackSuccess } from "@/lib/feedback";
import { onQueueChange, saveOrQueue } from "@/lib/offline-queue";
import type { ExerciseMeta } from "@/lib/exercises";
import { getConfig } from "@/lib/exercises";
import {
  createWorkoutSession,
  finishWorkoutSet,
  correctCompletedWorkoutSet,
  extendWorkoutRest,
  pauseWorkout,
  markWorkoutNow,
  readWorkoutSession,
  recordWorkoutRep,
  startWorkoutSet,
  summarizeWorkout,
  undoWorkoutRep,
  validateWorkoutSearch,
  workoutSessionStorageKey,
  writeWorkoutMetadata,
  writeWorkoutSession,
  type WorkoutSession,
} from "@/lib/workout-session";
import { formatDecimal } from "@/lib/format-number";
import {
  asGhostCloudClient,
  cloudGhost,
  keepGhost,
  markRep,
  readGhost,
  uploadGhost,
  validWorkoutId,
  type Ghost,
} from "@/lib/ghost";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";

type PushMode = "nose" | "manual" | "camera";

export const Route = createFileRoute("/_authenticated/workout/$exerciseId")({
  // All are named, or the router would hand on a refused value as it stands in the address.
  validateSearch: (search: Record<string, unknown>): ReturnType<typeof validateWorkoutSearch> => ({
    mode: undefined,
    sets: undefined,
    reps: undefined,
    rest_s: undefined,
    title: undefined,
    ...validateWorkoutSearch(search),
  }),
  head: ({ params }) => ({
    meta: [{ title: `${params.exerciseId === "pushup" ? "Liegestütze" : "Training"} — Alo` }],
  }),
  component: WorkoutScreen,
});

const MOTIVATIONAL = [
  "Atme — und weiter.",
  "Du bist stärker als gestern.",
  "Noch einer. Und noch einer.",
  "Form vor Tempo.",
  "Stark!",
  "Beast-Modus aktiv.",
  "Halte durch — du schaffst das.",
  "Power!",
];

const NOT_WAITING = { since: null, before: 0 };

let workoutVisitSequence = 0;

const MODE_LABEL: Record<PushMode, string> = {
  nose: "Nase",
  manual: "Manuell",
  camera: "Kamera",
};

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, "0")}:${r.toString().padStart(2, "0")}`;
}

function WorkoutScreen() {
  const { exerciseId } = useParams({ from: "/_authenticated/workout/$exerciseId" });
  const search = useSearch({ from: "/_authenticated/workout/$exerciseId" });
  const navigate = useNavigate();

  const [exercise, setExercise] = useState<ExerciseMeta | null>(null);
  const [exerciseMissing, setExerciseMissing] = useState(false);
  const [exerciseLoadError, setExerciseLoadError] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const workoutVisitIdRef = useRef<number | null>(null);
  if (workoutVisitIdRef.current === null) workoutVisitIdRef.current = ++workoutVisitSequence;
  const workoutVisitId = workoutVisitIdRef.current;
  const routeContextKey = workoutContextKey(userId, exerciseId, search);
  const saveContextKey = workoutContextKey(userId, exerciseId, {});
  const contextGenerationRef = useRef({ key: "", generation: 0 });
  contextGenerationRef.current = nextWorkoutContextGeneration(
    contextGenerationRef.current,
    routeContextKey,
  );
  const currentWorkoutContext = workoutContextToken(workoutVisitId, contextGenerationRef.current);
  const workoutContextRef = useRef(currentWorkoutContext);
  workoutContextRef.current = currentWorkoutContext;
  const [best, setBest] = useState<number | null>(null);
  const [latestCount, setLatestCount] = useState<number | null>(null);
  const [latestStatus, setLatestStatus] = useState<
    "loading" | "loaded" | "empty" | "error" | "unavailable"
  >("loading");
  const [bestStatus, setBestStatus] = useState<
    "loading" | "loaded" | "empty" | "error" | "unavailable"
  >("loading");

  const [active, setActive] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [focused, setFocused] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const savingOwnerRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const releaseSaveLock = useCallback((owner: string) => {
    if (savingOwnerRef.current !== owner) return;
    savingOwnerRef.current = null;
    savingRef.current = false;
    if (mountedRef.current && workoutContextRef.current === owner) setSaving(false);
  }, []);
  const [savedHint, setSavedHint] = useState<string | null>(null);
  const [motionError, setMotionError] = useState<string | null>(null);
  const [motivation, setMotivation] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const unplannedDraftRevision = useRef(0);
  const [editingCompletedSet, setEditingCompletedSet] = useState<number | null>(null);
  const [completedSetEditValue, setCompletedSetEditValue] = useState("");
  const [completedSetEditError, setCompletedSetEditError] = useState<string | null>(null);
  const [completedSetEditOwner, setCompletedSetEditOwner] = useState<string | null>(null);
  const manualInputRef = useRef("");
  const setManualInputValue = useCallback((value: string) => {
    manualInputRef.current = value;
    setManualInput(value);
  }, []);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [summary, setSummary] = useState<WorkoutResultValues | null>(null);
  const [repGrades, setRepGrades] = useState<{ grade: number; full: boolean }[]>([]);
  // RPE-Abfrage (1–10) vor dem endgültigen Speichern
  const [awaitingRpe, setAwaitingRpe] = useState(false);
  /** Since when a set without a plan waits for that answer, and how long it has waited before. */
  const [waiting, setWaiting] = useState<{ since: number | null; before: number }>(NOT_WAITING);
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const [sessionHydrated, setSessionHydrated] = useState(false);
  const [draftConflict, setDraftConflict] = useState<WorkoutSession | null>(null);
  const completedEditOwnerRef = useRef("");
  const hydratedSessionKey = useRef<string | null>(null);
  const observedCount = useRef(0);
  useEffect(() => {
    const editOwner = JSON.stringify([routeContextKey, session?.id ?? null]);
    if (completedEditOwnerRef.current === editOwner) return;
    completedEditOwnerRef.current = editOwner;
    setEditingCompletedSet(null);
    setCompletedSetEditValue("");
    setCompletedSetEditError(null);
    setCompletedSetEditOwner(null);
  }, [routeContextKey, session?.id]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  useEffect(() => {
    const owner = savingOwnerRef.current;
    if (owner && owner !== currentWorkoutContext) {
      savingOwnerRef.current = null;
      savingRef.current = false;
      setSaving(false);
    } else if (!owner) {
      // A stale finalizer may have released its ref lock just before this effect ran.
      setSaving(false);
    }
  }, [currentWorkoutContext, releaseSaveLock]);
  const restRemaining =
    session?.phase === "rest" && session.restEndsAt
      ? Math.max(0, Math.ceil((session.restEndsAt - now) / 1000))
      : null;

  const isPushup = exerciseId === "pushup";
  /** Exercises whose form the camera can judge. */
  const canFilm = isPushup || exerciseId === "squat";
  const pushMode: PushMode =
    canFilm && (search.mode === "nose" || search.mode === "manual" || search.mode === "camera")
      ? search.mode
      : "nose";
  const useCamera = canFilm && pushMode === "camera";
  const useManual = canFilm && pushMode === "manual";
  const isPlanned = !!(search.sets || search.reps || search.rest_s || search.title);
  const plan = useMemo(
    () => ({
      sets: search.sets ?? 1,
      reps: search.reps ?? null,
      restSeconds: search.rest_s ?? 60,
      title: search.title ?? null,
    }),
    [search.sets, search.reps, search.rest_s, search.title],
  );

  const planResult = {
    wins: session?.setReps.filter((reps) => plan.reps !== null && reps >= plan.reps).length ?? 0,
    total:
      isPlanned && session?.phase === "completed"
        ? session.setReps.reduce((sum, reps) => sum + reps, 0)
        : null,
  };

  const planPhase =
    session &&
    {
      preparation: "Bereit",
      active: "Läuft",
      rest: "Pause",
      paused: "Angehalten",
      completed: "Geschafft",
    }[session.phase];

  const planHint =
    planResult.total !== null
      ? "Speichere jetzt dein Training."
      : restRemaining !== null
        ? "Atme durch. Weiter geht es, wenn du bereit bist."
        : session?.phase === "paused"
          ? "Dein Stand ist gesichert."
          : null;

  // While repetitions are counted the menus are away: a tap beside the surface would leave the page.
  useEffect(() => {
    if (!active) return;
    document.documentElement.dataset.aloRunning = "true";
    return () => {
      delete document.documentElement.dataset.aloRunning;
    };
  }, [active]);
  // Nobody touches the phone while holding a plank or resting: the screen stays on.
  useAwake(active || countdown !== null || session?.phase === "rest");

  /** The one line above every state of a training. */
  const trainingHead = () => {
    return (
      <>
        <div className="alo-focus-toolbar">
          <Link to="/exercises" className="alo-focus-back" aria-label="Zurück zu den Übungen">
            <ChevronLeft aria-hidden="true" />
          </Link>
          {!focused && <AloHomeLink iconOnly />}
          <h1 className="alo-focus-name">
            {isPushup ? "Liegestütze" : (exercise?.name ?? "Training")}
            {isPushup && <small>{MODE_LABEL[pushMode]}</small>}
          </h1>
          <button
            type="button"
            className="alo-btn"
            aria-label={focused ? "Details anzeigen" : "Fokusmodus"}
            onClick={() => setFocused((v) => !v)}
          >
            {focused ? "Details" : "Fokus"}
          </button>
        </div>
        {isPlanned && session && !summary && (
          <div className="alo-session-strip" role="status">
            <strong>
              Satz {Math.min(session.currentSet, plan.sets)} von {plan.sets}
            </strong>
            <span>{planPhase}</span>
            <span>
              {planResult.total ?? session.currentReps}
              {plan.reps && planResult.total === null ? ` von ${plan.reps}` : ""}{" "}
              {workoutCountUnit(exercise?.unit ?? "reps")}
            </span>
            {/* One piece for every set: done, running, still to come. */}
            <span className="training-session-steps" aria-hidden="true">
              {Array.from({ length: plan.sets }, (_, index) => (
                <i
                  key={index}
                  style={
                    {
                      "--share":
                        index < session.setReps.length
                          ? 1
                          : index === session.setReps.length && plan.reps
                            ? Math.min(1, session.currentReps / plan.reps)
                            : 0,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
          </div>
        )}
      </>
    );
  };
  // Effective detection: camera and typing take the place of what the exercise uses otherwise.
  const detection = useMemo(() => {
    if (!exercise) return "touch" as const;
    if (useCamera || useManual) return "touch" as const; // driven externally / not at all
    return exercise.detection_type;
  }, [exercise, useCamera, useManual]);

  const {
    count,
    pop,
    bump,
    reset: resetEngine,
    setCount: setEngineCount,
    decrement,
  } = useExerciseEngine({
    exerciseId,
    detection,
    active: useCamera ? false : active, // when camera-driven, we bump() from camera
    onTick: (n) => {
      feedbackRep(n);
      if (n > 0 && n % 5 === 0) {
        setMotivation(MOTIVATIONAL[Math.floor(Math.random() * MOTIVATIONAL.length)]);
      }
    },
  });

  // Camera detector — only mounted for camera mode
  const cameraBump = useCallback(
    (q: RepQuality) => {
      setRepGrades((prev) => [...prev, { grade: q.grade, full: q.full }]);
      bump();
    },
    [bump],
  );
  const {
    videoRef,
    error: cameraError,
    ready: cameraReady,
    status: cameraStatus,
    jointAngle,
    liveCue,
    lastQuality,
  } = useCameraDetection({
    active: useCamera && active,
    movement: isPushup ? "pushup" : "squat",
    onRep: cameraBump,
  });

  useEffect(() => {
    if (!useCamera || !cameraError) return;
    setActive(false);
    setStartedAt(null);
    setSession((current) => (current ? pauseWorkout(current) : current));
  }, [useCamera, cameraError]);

  const formStats = useMemo(() => {
    if (repGrades.length === 0) return null;
    const avg = repGrades.reduce((s, r) => s + r.grade, 0) / repGrades.length;
    return {
      formScore: Math.round(avg * 10) / 10,
      cleanReps: repGrades.filter((r) => r.full && r.grade >= 4).length,
    };
  }, [repGrades]);

  // Load exercise + user best
  useEffect(() => {
    let cancelled = false;
    setExercise(null);
    setExerciseLoadError(false);
    setExerciseMissing(false);
    setBest(null);
    setLatestCount(null);
    setLatestStatus("loading");
    setBestStatus("loading");
    setUserId(null);
    (async () => {
      try {
        const [{ data: u, error: userError }, { data: ex, error: exerciseError }] =
          await Promise.all([
            supabase.auth.getSession(),
            supabase.from("exercises").select("*").eq("id", exerciseId).maybeSingle(),
          ]);
        if (cancelled) return;
        if (userError || exerciseError) {
          setExerciseLoadError(true);
          setLatestStatus("error");
          setBestStatus("error");
          return;
        }
        if (!ex) {
          setExerciseMissing(true);
          return;
        }
        setExercise(ex as ExerciseMeta);
        if (!u.session) {
          setLatestStatus("unavailable");
          setBestStatus("unavailable");
          return;
        }
        setUserId(u.session.user.id);
        const [
          { data: p, error: profileError },
          { data: history, error: historyError },
          { data: highest, error: highestError },
        ] = await Promise.all([
          supabase
            .from("profiles")
            .select("personal_bests, best_count")
            .eq("id", u.session.user.id)
            .maybeSingle(),
          supabase
            .from("workouts")
            .select("count")
            .eq("user_id", u.session.user.id)
            .eq("exercise_id", exerciseId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("workouts")
            .select("count")
            .eq("user_id", u.session.user.id)
            .eq("exercise_id", exerciseId)
            .order("count", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (cancelled) return;
        const latest = history?.count ?? null;
        setLatestCount(latest);
        setLatestStatus(historyError ? "error" : latest === null ? "empty" : "loaded");
        const personalBest = workoutBest(
          exerciseId,
          p?.personal_bests as Record<string, number> | null,
          p?.best_count,
          highest?.count ?? null,
        );
        setBest(personalBest);
        setBestStatus(
          profileError || highestError ? "error" : personalBest === null ? "empty" : "loaded",
        );
      } catch {
        if (cancelled) return;
        setExerciseLoadError(true);
        setLatestStatus("error");
        setBestStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exerciseId]);

  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    const key = workoutSessionStorageKey(userId, exerciseId);
    hydratedSessionKey.current = null;
    setSessionHydrated(false);
    setDraftConflict(null);
    setSummary(null);
    setAwaitingRpe(false);
    setWaiting(NOT_WAITING);
    let restored: WorkoutSession | null = null;
    try {
      restored = readWorkoutSession(window.localStorage, key);
    } catch {
      // A blocked Storage accessor must not prevent an in-memory workout.
    }
    if (restored) {
      const planMatches =
        restored.plan.sets === plan.sets &&
        restored.plan.reps === plan.reps &&
        restored.plan.restSeconds === plan.restSeconds &&
        restored.plan.title === plan.title;
      if (!planMatches) {
        // Do not replace an unfinished draft with a new route plan without an explicit choice.
        setDraftConflict(restored);
        setSession(null);
        setSessionHydrated(true);
        return;
      }
      const safeRestore = restored.phase === "active" ? pauseWorkout(restored) : restored;
      setSession(safeRestore);
      setEngineCount(safeRestore.currentReps);
      if (useManual) {
        const restoredCount =
          safeRestore.phase === "completed"
            ? summarizeWorkout(safeRestore).actualReps
            : safeRestore.currentReps;
        setManualInputValue(restoredCount ? String(restoredCount) : "");
      }
      setActive(false);
      setStartedAt(safeRestore.startedAt ?? null);
      observedCount.current = restored.currentReps;
    } else {
      setSession(isPlanned ? createWorkoutSession(plan) : null);
      setEngineCount(0);
      setManualInputValue("");
      setActive(false);
      setStartedAt(null);
      observedCount.current = 0;
    }
    hydratedSessionKey.current = key;
    setSessionHydrated(true);
  }, [userId, exerciseId, isPlanned, plan, setEngineCount, setManualInputValue, useManual]);

  useEffect(() => {
    if (!userId || !session || !sessionHydrated || draftConflict || typeof window === "undefined")
      return;
    const key = workoutSessionStorageKey(userId, exerciseId);
    if (hydratedSessionKey.current !== key) return;
    writeWorkoutSession(window.localStorage, key, session);
    markWorkoutNow(userId, exerciseId);
  }, [userId, exerciseId, session, sessionHydrated, draftConflict]);

  // Keep a paused draft if the user navigates away or backgrounds this page.
  const sessionRef = useRef(session);
  const userRef = useRef(userId);
  useEffect(() => {
    sessionRef.current = session;
    userRef.current = userId;
  }, [session, userId]);
  useEffect(() => {
    const persistPaused = () => {
      const current = sessionRef.current;
      const uid = userRef.current;
      if (!current || !uid || current.phase === "completed" || current.phase === "paused") return;
      writeWorkoutSession(
        window.localStorage,
        workoutSessionStorageKey(uid, exerciseId),
        pauseWorkout(current, Date.now()),
      );
    };
    window.addEventListener("pagehide", persistPaused);
    window.addEventListener("beforeunload", persistPaused);
    return () => {
      window.removeEventListener("pagehide", persistPaused);
      window.removeEventListener("beforeunload", persistPaused);
    };
  }, [exerciseId]);

  useEffect(() => {
    if (!startedAt && session?.phase !== "rest" && session?.phase !== "active") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt, session?.phase]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      setActive(true);
      setStartedAt((s) => s ?? Date.now());
      if (isPlanned)
        setSession((current) => (current ? startWorkoutSet(current) : createWorkoutSession(plan)));
      setMotionError(null);
      setSavedHint(null);
      return;
    }

    const id = window.setTimeout(() => setCountdown((value) => (value ?? 0) - 1), 900);
    return () => window.clearTimeout(id);
  }, [countdown, isPlanned, plan]);

  useEffect(() => {
    if (!isPlanned || !session || session.phase !== "active") {
      observedCount.current = count;
      return;
    }
    const delta = count - observedCount.current;
    observedCount.current = count;
    if (delta <= 0) return;
    setSession((current) => {
      if (!current || current.phase !== "active") return current;
      let next = current;
      // A hold may catch up several seconds at once; those beyond the goal belong to no set.
      for (let i = 0; i < delta; i++)
        if (next.plan.reps === null || next.currentReps < next.plan.reps)
          next = recordWorkoutRep(next);
      if (next.plan.reps !== null && next.currentReps >= next.plan.reps) {
        next = finishWorkoutSet(next);
        setActive(false);
        setStartedAt(null);
        observedCount.current = 0;
        resetEngine();
      }
      return next;
    });
  }, [count, isPlanned, session, resetEngine]);

  const start = useCallback(async () => {
    if (savingRef.current) return;
    if (detection === "motion_vertical" || detection === "combo") {
      const ok = await ensureMotionPermission();
      if (!ok) {
        setMotionError("Bewegungssensor wurde nicht freigegeben.");
        return;
      }
    }
    setCountdown(3);
    if (isPlanned)
      setSession((current) =>
        current
          ? { ...current, phase: "preparation", startedAt: current.startedAt ?? Date.now() }
          : createWorkoutSession(plan),
      );
    setActive(false);
    setStartedAt(null);
    setMotionError(null);
    setSavedHint(null);
    setSummary(null);
  }, [detection, isPlanned, plan]);

  const handleSurfaceTap = useCallback(() => {
    if (useCamera) return;
    if (detection === "timer" || detection === "motion_vertical") return;
    // Another tap must not start "Los in 3 …" over again.
    if (countdown !== null) return;
    if (!active) {
      if (isPlanned && session && ["rest", "paused", "completed"].includes(session.phase)) return;
      start();
      return;
    }
    bump();
  }, [useCamera, detection, countdown, active, start, bump, isPlanned, session]);

  // Counting on touch-down is quicker than on click. Enter and Space only send the click.
  const lastTouchDown = useRef(0);
  const surfaceEvents = {
    onPointerDown: () => {
      lastTouchDown.current = Date.now();
      handleSurfaceTap();
    },
    onClick: (event: { detail: number }) => {
      if (event.detail === 0 && Date.now() - lastTouchDown.current > 700) handleSurfaceTap();
    },
  };

  const finish = () => {
    if (savingRef.current) return;
    if (useManual && editingCompletedSet !== null) {
      setSavedHint("Bitte die Satzkorrektur zuerst übernehmen oder abbrechen.");
      return;
    }
    const total = isPlanned && session ? summarizeWorkout(session, Date.now()).actualReps : count;
    if (total <= 0 || !userId || !exercise) {
      resetAll();
      return;
    }
    // Nothing goes on counting while the question about the effort is open.
    if (!useManual && active) {
      setActive(false);
      if (isPlanned) {
        setStartedAt(null);
        setSession((current) => (current?.phase === "active" ? pauseWorkout(current) : current));
      } else setWaiting((before) => ({ ...before, since: Date.now() }));
    }
    setAwaitingRpe(true);
  };

  /** Back from that question, to go on where the set stood. */
  const goOn = () => {
    setAwaitingRpe(false);
    if (waiting.since === null) return;
    const { since } = waiting;
    setWaiting(({ before }) => ({ since: null, before: before + Date.now() - since }));
    setActive(true);
  };

  const saveWithRpe = async (rpe: number | null) => {
    const saveOwner = workoutContextRef.current;
    if (savingOwnerRef.current && savingOwnerRef.current !== saveOwner)
      releaseSaveLock(savingOwnerRef.current);
    if (savingRef.current) return;
    const sessionSummary = isPlanned && session ? summarizeWorkout(session, Date.now()) : null;
    const savedCount = sessionSummary?.actualReps ?? count;
    if (savedCount <= 0 || !userId || !exercise) {
      resetAll();
      return;
    }
    if (savedCount > 1000) {
      setAwaitingRpe(false);
      setSavedHint(
        "Speichern nicht möglich: Pro Training sind höchstens 1.000 Wiederholungen erlaubt. Dein Entwurf bleibt erhalten.",
      );
      return;
    }
    setAwaitingRpe(false);
    savingRef.current = true;
    savingOwnerRef.current = saveOwner;
    setSaving(true);
    setActive(false);
    const durationAtFirstAttempt =
      sessionSummary?.actualDurationMs ??
      (startedAt ? (waiting.since ?? Date.now()) - startedAt - waiting.before : 0);
    const payload = {
      user_id: userId,
      exercise_id: exerciseId,
      count: savedCount,
      form_score: formStats?.formScore ?? null,
      clean_reps: formStats?.cleanReps ?? null,
      rpe,
    };
    const draftKey =
      session?.id ??
      unplannedWorkoutDraftKey(
        workoutVisitId,
        unplannedDraftRevision.current,
        "activity",
        startedAt,
      );
    const payloadKey = JSON.stringify(payload);
    const identityContextKey = saveContextKey;
    const identityLookupKey = workoutSaveIdentityLookupKey(
      identityContextKey,
      draftKey,
      payloadKey,
    );
    const pendingIdentity = resolvePendingWorkoutSaveIdentity(
      identityContextKey,
      draftKey,
      payloadKey,
      pendingWorkoutSaveCache.get(identityLookupKey) ?? null,
      () => globalThis.crypto?.randomUUID?.() ?? `workout-${Date.now()}-${Math.random()}`,
      () => new Date().toISOString(),
      durationAtFirstAttempt,
    );
    pendingWorkoutSaveCache.set(identityLookupKey, pendingIdentity);
    const draftStorageKey = workoutSessionStorageKey(userId, exerciseId);
    let draftStorage: Storage | null = null;
    try {
      if (typeof window !== "undefined") draftStorage = window.localStorage;
    } catch {
      // Storage may be blocked; save completion must still be handled safely.
    }
    const capturedDraft = draftStorage
      ? captureWorkoutDraft(draftStorage, draftStorageKey, session)
      : null;
    const duration_ms = pendingIdentity.durationMs;
    // Offline landet das Training in der Warteschlange und wird später nachgesendet.
    try {
      let saveResult;
      try {
        saveResult = await saveOrQueue("workouts", {
          id: pendingIdentity.id,
          ...payload,
          duration_ms,
          created_at: pendingIdentity.createdAt,
        });
      } catch {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Daten bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      let error: unknown;
      let queued: boolean;
      try {
        ({ error, queued } = saveResult);
      } catch {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Daten bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      if (error) {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Daten bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      const uiContextStillCurrent =
        mountedRef.current &&
        workoutContextRef.current === saveOwner &&
        JSON.stringify(sessionRef.current) === JSON.stringify(session);
      const finalization = finalizeWorkoutSave({
        outcome: queued ? "queued" : "saved",
        storage: draftStorage,
        captured: capturedDraft,
        identityLookupKey,
        uiCurrent: uiContextStillCurrent,
        onConfirmedSuccess: () => {
          if (isPlanned && sessionSummary && draftStorage)
            writeWorkoutMetadata(draftStorage, {
              version: 1,
              rowId: pendingIdentity.id,
              userId,
              exerciseId,
              partial: sessionSummary.partial,
              summary: { ...sessionSummary, actualReps: savedCount, actualDurationMs: duration_ms },
              createdAt: pendingIdentity.createdAt,
            });
        },
      });
      if (!uiContextStillCurrent) return;
      const set = marks.current;
      if (canRace && ghostCurrent() && set.length === savedCount && set.at(-1)! > 0) {
        const candidate = {
          date: pendingIdentity.createdAt,
          marks: [...set],
          ...(validWorkoutId(pendingIdentity.id) ? { workoutId: pendingIdentity.id } : {}),
        };
        keepGhost(userId, exerciseId, candidate);
        // Only a confirmed workout can enter the private cloud history. An offline best is retried
        // on the next visit/reconnection, after the workout queue has saved it.
        if (!queued)
          void uploadGhost(asGhostCloudClient(supabase), userId, candidate, ghostCurrent);
      }
      try {
        feedbackSuccess();
      } catch {
        // Optional success feedback must not turn a completed save into a retry prompt.
      }
      const newBest = !sessionSummary?.partial && savedCount > (best ?? -1);
      if (newBest && !queued) celebrate();
      setSummary({
        count: savedCount,
        durationMs: duration_ms,
        isBest: newBest && !queued,
        formScore: formStats?.formScore ?? null,
        cleanReps: formStats?.cleanReps ?? null,
        rpe,
        plannedSets: sessionSummary?.plannedSets,
        actualSets: sessionSummary?.actualSets,
        plannedReps: sessionSummary?.plannedReps,
        actualReps: sessionSummary?.actualReps,
        partial: sessionSummary?.partial,
      });
      setLatestCount(savedCount);
      setLatestStatus("loaded");
      if (queued) {
        setSavedHint("Auf diesem Gerät vorgemerkt – Bestwert nach Synchronisierung prüfen");
      } else if (newBest) {
        setBest(savedCount);
        setBestStatus("loaded");
        setSavedHint(`Neuer Bestwert: ${savedCount}${exercise.unit === "seconds" ? " Sek." : ""}`);
      } else {
        setSavedHint("Training gespeichert");
      }
      if (!finalization.uiDraftClosed) {
        setSavedHint(
          queued
            ? "Auf diesem Gerät vorgemerkt. Der lokale Entwurf konnte nicht sicher bereinigt werden."
            : "Training gespeichert. Der lokale Entwurf konnte nicht sicher bereinigt werden.",
        );
      }
      setActive(false);
      setStartedAt(null);
      setCountdown(null);
      setWaiting(NOT_WAITING);
      resetEngine();
      setSession(null);
      if (!session) unplannedDraftRevision.current += 1;
    } finally {
      releaseSaveLock(saveOwner);
    }
  };

  const resetAll = () => {
    if (savingRef.current) return;
    if (canRace && userId && ghostCurrent())
      setGhostState({ scope: ghostScope, ghost: readGhost(userId, exerciseId) });
    const draftKey =
      session?.id ??
      unplannedWorkoutDraftKey(
        workoutVisitId,
        unplannedDraftRevision.current,
        useManual ? "manual" : "activity",
        useManual ? manualInputRef.current : startedAt,
      );
    clearPendingWorkoutSaveContext(saveContextKey, draftKey);
    unplannedDraftRevision.current += 1;
    setActive(false);
    setStartedAt(null);
    setCountdown(null);
    setSummary(null);
    setAwaitingRpe(false);
    setWaiting(NOT_WAITING);
    setManualInput("");
    resetEngine();
    setSavedHint(null);
    setMotivation(null);
    setRepGrades([]);
    setSession(isPlanned ? createWorkoutSession(plan) : null);
    try {
      if (userId && typeof window !== "undefined")
        window.localStorage.removeItem(workoutSessionStorageKey(userId, exerciseId));
    } catch {
      // Draft cleanup is best effort.
    }
  };

  const elapsed = startedAt ? Math.max(0, (waiting.since ?? now) - startedAt - waiting.before) : 0;

  // The ghost: a set without a plan, counted by Alo, runs against the best one of this exercise.
  const canRace = !isPlanned && !useManual && exercise !== null && exercise.unit !== "seconds";
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const ghostScope = JSON.stringify([userId, ownerEpoch, exerciseId, canRace]);
  const ghostScopeRef = useRef(ghostScope);
  ghostScopeRef.current = ghostScope;
  const ghostCurrent = () =>
    !!userId &&
    getAloOwner() === userId &&
    getAloOwnerEpoch() === ownerEpoch &&
    ghostScopeRef.current === ghostScope;
  const [ghostState, setGhostState] = useState<{ scope: string; ghost: Ghost | null } | null>(null);
  const ghost = ghostState?.scope === ghostScope && ghostCurrent() ? ghostState.ghost : null;
  const marks = useRef<number[]>([]);
  const raceActive = useRef(active);
  raceActive.current = active;
  useEffect(() => {
    marks.current = [];
    if (!canRace || !userId || getAloOwner() !== userId) {
      setGhostState(null);
      return;
    }
    const owner = userId;
    let cancelled = false;
    let loadingGhost = false;
    let runAgain = false;
    const current = () =>
      !cancelled &&
      getAloOwner() === owner &&
      getAloOwnerEpoch() === ownerEpoch &&
      ghostScopeRef.current === ghostScope;
    setGhostState({ scope: ghostScope, ghost: readGhost(owner, exerciseId) });
    const sync = async () => {
      if (!current() || raceActive.current) return;
      if (loadingGhost) {
        runAgain = true;
        return;
      }
      loadingGhost = true;
      try {
        const client = asGhostCloudClient(supabase);
        const local = readGhost(owner, exerciseId);
        if (local?.workoutId) await uploadGhost(client, owner, local, current);
        if (!current()) return;
        const remote = await cloudGhost(client, owner, exerciseId, current);
        if (!current() || remote === undefined) return;
        if (remote) keepGhost(owner, exerciseId, remote);
        // Never change a race's opponent while the current set is in progress.
        if (!raceActive.current)
          setGhostState({ scope: ghostScope, ghost: readGhost(owner, exerciseId) });
      } finally {
        loadingGhost = false;
        if (runAgain) {
          runAgain = false;
          void sync();
        }
      }
    };
    void sync();
    const stopQueue = onQueueChange(() => {
      if (current() && readGhost(owner, exerciseId)?.workoutId) void sync();
    });
    window.addEventListener("online", sync);
    return () => {
      cancelled = true;
      stopQueue();
      window.removeEventListener("online", sync);
    };
  }, [canRace, userId, exerciseId, ownerEpoch, ghostScope]);
  useEffect(() => {
    // Rests and the question about the effort are not part of the time of a set.
    if (canRace && (active || count === 0))
      marks.current = markRep(
        marks.current,
        count,
        startedAt ? Date.now() - startedAt - waiting.before : 0,
      );
  }, [canRace, active, count, startedAt, waiting.before]);
  const pace =
    startedAt && count > 0 && exercise?.unit !== "seconds" ? count / (elapsed / 60000) : 0;
  const latestStatValue =
    latestStatus === "loading"
      ? "Lädt …"
      : latestStatus === "error"
        ? "Nicht verfügbar"
        : latestStatus === "unavailable"
          ? "Nicht verfügbar"
          : latestStatus === "empty"
            ? "Noch keine Erfassung"
            : String(latestCount ?? 0);
  const latestStatUnit =
    latestStatus === "loaded" ? workoutCountUnit(exercise?.unit ?? "reps") : undefined;
  const bestStatValue =
    bestStatus === "loading"
      ? "Lädt …"
      : bestStatus === "error" || bestStatus === "unavailable"
        ? "Nicht verfügbar"
        : bestStatus === "empty"
          ? "Noch kein Bestwert"
          : (best?.toString() ?? "Noch kein Bestwert");
  const cfg = exercise ? getConfig(exerciseId) : null;
  const isTapDriven = !useCamera && (detection === "touch" || detection === "combo");

  const continueSavedDraft = () => {
    if (!draftConflict || savingRef.current) return;
    const savedPlan = draftConflict.plan;
    setSessionHydrated(false);
    setDraftConflict(null);
    void navigate({
      to: "/workout/$exerciseId",
      params: { exerciseId },
      replace: true,
      search: {
        mode: pushMode,
        sets: savedPlan.sets,
        reps: savedPlan.reps ?? undefined,
        rest_s: savedPlan.restSeconds,
        title: savedPlan.title ?? undefined,
      },
    });
  };

  const discardSavedDraft = () => {
    if (!draftConflict || !userId || savingRef.current || typeof window === "undefined") return;
    const key = workoutSessionStorageKey(userId, exerciseId);
    clearPendingWorkoutSaveContext(saveContextKey, draftConflict.id);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // The user explicitly discarded the in-memory draft; storage cleanup is best effort.
    }
    hydratedSessionKey.current = key;
    setDraftConflict(null);
    setSession(isPlanned ? createWorkoutSession(plan) : null);
    setEngineCount(0);
    setManualInput("");
    setActive(false);
    setStartedAt(null);
    observedCount.current = 0;
    setSessionHydrated(true);
  };

  if (exerciseMissing)
    return (
      <main data-studio-detail="missing-skill" className="training-session">
        <TrainingPathArt />
        <h1>Übung nicht gefunden</h1>
        <p>Diese Übung ist nicht mehr in deiner Auswahl verfügbar.</p>
        <button type="button" onClick={() => navigate({ to: "/exercises" })}>
          Zur Übungsliste
        </button>
      </main>
    );
  if (!exercise) {
    return (
      <main className="training-session" {...exerciseTone(exerciseId)}>
        {trainingHead()}
        <section
          className="training-session-stage"
          role={exerciseLoadError ? "alert" : "status"}
          aria-busy={!exerciseLoadError}
        >
          {exerciseLoadError ? (
            <>
              <p>Übung und Trainingsdaten konnten nicht geladen werden.</p>
              <button
                type="button"
                className="training-session-main"
                onClick={() => window.location.reload()}
              >
                Erneut versuchen
              </button>
            </>
          ) : (
            <p>Deine Übung wird geladen …</p>
          )}
        </section>
      </main>
    );
  }

  const isHold = exercise.unit === "seconds";
  /** Shows the movement until the first repetition. Its place stays, so the ring never jumps. */
  const demo = (away: boolean) =>
    hasFigure(exerciseId) && (
      <span className="alo-workout-demo" data-figure-card="" data-away={away || undefined}>
        <ExerciseFigure id={exerciseId} />
      </span>
    );

  if (draftConflict) {
    const saved = draftConflict.plan;
    const done = summarizeWorkout(draftConflict).actualReps;
    return (
      <main className="training-session" {...exerciseTone(exerciseId)}>
        {trainingHead()}
        <section className="training-session-stage" role="alert" aria-labelledby="saved-draft">
          {demo(false)}
          <h2 id="saved-draft">Hier wartet noch ein Training</h2>
          <p>
            {saved.title ? <strong>{saved.title}: </strong> : null}
            {saved.sets} {saved.sets === 1 ? "Satz" : "Sätze"}
            {saved.reps ? ` mit je ${formatWorkoutCount(saved.reps, exercise.unit)}` : ""}
          </p>
          <p>Geschafft: {formatWorkoutCount(done, exercise.unit)}. Noch nicht gespeichert.</p>
        </section>
        <div className="training-session-side">
          <div className="training-session-actions">
            <button type="button" className="training-session-main" onClick={continueSavedDraft}>
              Weitermachen
            </button>
            <button type="button" className="training-session-second" onClick={discardSavedDraft}>
              Verwerfen und neuen Plan starten
            </button>
          </div>
        </div>
      </main>
    );
  }

  const manualEnabled = !isPlanned || session?.phase === "active";
  const updateManualInput = (value: string) => {
    if (savingRef.current) return;
    const parsed = value === "" ? 0 : parseManualCount(value);
    const nextValue = value === "" ? "" : parsed === null ? value : String(parsed);
    setManualInputValue(nextValue);
    if (isPlanned)
      setSession((s) =>
        s?.phase === "active" && parsed !== null ? { ...s, currentReps: parsed } : s,
      );
  };
  const beginCompletedSetEdit = (index: number) => {
    if (!session || session.setReps[index] === undefined || savingRef.current) return;
    setEditingCompletedSet(index);
    setCompletedSetEditValue(String(session.setReps[index] ?? ""));
    setCompletedSetEditError(null);
    setCompletedSetEditOwner(JSON.stringify([routeContextKey, session.id]));
    setAwaitingRpe(false);
  };
  const cancelCompletedSetEdit = () => {
    setEditingCompletedSet(null);
    setCompletedSetEditValue("");
    setCompletedSetEditError(null);
    setCompletedSetEditOwner(null);
  };
  const applyCompletedSetEdit = () => {
    if (savingRef.current) return;
    const parsed = parseManualCount(completedSetEditValue);
    if (
      parsed === null ||
      editingCompletedSet === null ||
      !session ||
      completedSetEditOwner !== JSON.stringify([routeContextKey, session.id])
    ) {
      setCompletedSetEditError("Bitte eine ganze Zahl zwischen 0 und 1.000 eingeben.");
      return;
    }
    const next = correctCompletedWorkoutSet(session, editingCompletedSet, parsed);
    if (next === session && session.setReps[editingCompletedSet] !== parsed) {
      setCompletedSetEditError("Dieser Satz kann nicht korrigiert werden.");
      return;
    }
    setSession(next);
    if (next.phase === "completed") setManualInputValue(String(summarizeWorkout(next).actualReps));
    setAwaitingRpe(false);
    cancelCompletedSetEdit();
  };
  const completedSets = isPlanned && session && session.setReps.length > 0 && (
    <SetList
      sets={session.setReps.map((reps, index) => ({ id: `${session.id}-${index}`, count: reps }))}
      seconds={isHold}
      action={(_, index) =>
        !active &&
        !awaitingRpe && (
          <button
            type="button"
            aria-label={`Satz ${index + 1} korrigieren`}
            disabled={saving}
            onClick={() => beginCompletedSetEdit(index)}
          >
            <Pencil aria-hidden="true" />
          </button>
        )
      }
      edit={(_, index) =>
        editingCompletedSet === index && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              applyCompletedSetEdit();
            }}
          >
            <label>
              Satz {index + 1}
              <input
                aria-label={`Korrektur für Satz ${index + 1}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                value={completedSetEditValue}
                aria-invalid={completedSetEditError !== null}
                onChange={(event) => {
                  setCompletedSetEditValue(event.target.value);
                  setCompletedSetEditError(null);
                }}
              />
            </label>
            <button type="submit">Übernehmen</button>
            <button type="button" onClick={cancelCompletedSetEdit}>
              Abbrechen
            </button>
            {completedSetEditError && <p role="alert">{completedSetEditError}</p>}
          </form>
        )
      }
    />
  );

  const completedManualReps =
    session?.phase === "active" ? session.setReps.reduce((sum, reps) => sum + reps, 0) : 0;
  const manualInputState = manualWorkoutInput(manualInput, completedManualReps);
  const { error: manualInputError } = manualInputState;
  const canSubmitManual = manualInputState.canSubmit && editingCompletedSet === null;
  // Manual mode: user just types how many they did.
  const submitManual = () => {
    if (savingRef.current) return;
    if (editingCompletedSet !== null) {
      setSavedHint("Bitte die Satzkorrektur zuerst übernehmen oder abbrechen.");
      return;
    }
    const { count: n, error, canSubmit } = manualWorkoutInput(manualInput, completedManualReps);
    if (!canSubmit || n === null) {
      setSavedHint(error ?? "Zum Speichern mindestens 1 Wiederholung eintragen.");
      return;
    }
    if (!userId || !exercise) return;
    if (isPlanned && session) {
      if (session.phase !== "active") return;
      const activeBudgetState = manualWorkoutInput(manualInput, completedManualReps);
      if (activeBudgetState.error) {
        setSavedHint(activeBudgetState.error);
        return;
      }
      let next = { ...session, currentReps: n };
      next = finishWorkoutSet(next);
      setSession(next);
      setNow(Date.now());
      if (next.phase === "completed") {
        const total = next.setReps.reduce((sum, value) => sum + value, 0);
        setManualInputValue(String(total));
        setAwaitingRpe(total <= 1000);
        if (total > 1000)
          setSavedHint(
            "Pro Training sind höchstens 1.000 Wiederholungen erlaubt. Korrigiere einen Satz; dein Entwurf bleibt erhalten.",
          );
      } else {
        setManualInputValue("");
      }
      return;
    }
    setAwaitingRpe(true);
  };

  const saveManualWithRpe = async (rpe: number | null) => {
    const saveOwner = workoutContextRef.current;
    if (savingOwnerRef.current && savingOwnerRef.current !== saveOwner)
      releaseSaveLock(savingOwnerRef.current);
    if (savingRef.current) return;
    if (editingCompletedSet !== null) {
      setSavedHint("Bitte die Satzkorrektur zuerst übernehmen oder abbrechen.");
      return;
    }
    const inputAtSave = manualInputRef.current;
    const completedCountAtSave =
      session?.phase === "active" ? session.setReps.reduce((sum, reps) => sum + reps, 0) : 0;
    const inputState = manualWorkoutInput(inputAtSave, completedCountAtSave);
    if (inputState.error) {
      setSavedHint(inputState.error);
      return;
    }
    const sessionSummary = isPlanned && session ? summarizeWorkout(session) : null;
    const n = sessionSummary?.actualReps ?? inputState.count ?? 0;
    if (n <= 0) {
      setSavedHint("Zum Speichern mindestens 1 Wiederholung eintragen.");
      return;
    }
    if (!userId || !exercise) return;
    if (n > 1000) {
      setAwaitingRpe(false);
      setSavedHint(
        "Speichern nicht möglich: Pro Training sind höchstens 1.000 Wiederholungen erlaubt. Dein Entwurf bleibt erhalten.",
      );
      return;
    }
    setAwaitingRpe(false);
    savingRef.current = true;
    savingOwnerRef.current = saveOwner;
    setSaving(true);
    const payload = {
      user_id: userId,
      exercise_id: exerciseId,
      count: n,
      form_score: null,
      clean_reps: null,
      rpe,
    };
    const draftKey =
      session?.id ??
      unplannedWorkoutDraftKey(
        workoutVisitId,
        unplannedDraftRevision.current,
        "manual",
        inputAtSave,
      );
    const payloadKey = JSON.stringify(payload);
    const identityContextKey = saveContextKey;
    const identityLookupKey = workoutSaveIdentityLookupKey(
      identityContextKey,
      draftKey,
      payloadKey,
    );
    const pendingIdentity = resolvePendingWorkoutSaveIdentity(
      identityContextKey,
      draftKey,
      payloadKey,
      pendingWorkoutSaveCache.get(identityLookupKey) ?? null,
      () => globalThis.crypto?.randomUUID?.() ?? `workout-${Date.now()}-${Math.random()}`,
      () => new Date().toISOString(),
      sessionSummary?.actualDurationMs ?? 0,
    );
    pendingWorkoutSaveCache.set(identityLookupKey, pendingIdentity);
    const draftStorageKey = workoutSessionStorageKey(userId, exerciseId);
    let draftStorage: Storage | null = null;
    try {
      if (typeof window !== "undefined") draftStorage = window.localStorage;
    } catch {
      // Storage may be blocked; save completion must still be handled safely.
    }
    const capturedDraft = draftStorage
      ? captureWorkoutDraft(draftStorage, draftStorageKey, session)
      : null;
    const duration_ms = pendingIdentity.durationMs;
    try {
      let saveResult;
      try {
        saveResult = await saveOrQueue("workouts", {
          id: pendingIdentity.id,
          ...payload,
          duration_ms,
          created_at: pendingIdentity.createdAt,
        });
      } catch {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Eingaben bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      let error: unknown;
      let queued: boolean;
      try {
        ({ error, queued } = saveResult);
      } catch {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Eingaben bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      if (error) {
        if (mountedRef.current && workoutContextRef.current === saveOwner) {
          setSavedHint("Speichern fehlgeschlagen – deine Eingaben bleiben erhalten");
          setAwaitingRpe(true);
        }
        return;
      }
      const uiContextStillCurrent =
        mountedRef.current &&
        workoutContextRef.current === saveOwner &&
        manualInputRef.current === inputAtSave &&
        JSON.stringify(sessionRef.current) === JSON.stringify(session);
      const finalization = finalizeWorkoutSave({
        outcome: queued ? "queued" : "saved",
        storage: draftStorage,
        captured: capturedDraft,
        identityLookupKey,
        uiCurrent: uiContextStillCurrent,
        onConfirmedSuccess: () => {
          if (isPlanned && sessionSummary && draftStorage)
            writeWorkoutMetadata(draftStorage, {
              version: 1,
              rowId: pendingIdentity.id,
              userId,
              exerciseId,
              partial: sessionSummary.partial,
              summary: { ...sessionSummary, actualDurationMs: duration_ms },
              createdAt: pendingIdentity.createdAt,
            });
        },
      });
      if (!uiContextStillCurrent) return;
      setLatestCount(n);
      setLatestStatus("loaded");
      try {
        feedbackSuccess();
      } catch {
        // Optional success feedback must not turn a completed save into a retry prompt.
      }
      const newBest = !sessionSummary?.partial && n > (best ?? -1);
      setSummary({
        count: n,
        durationMs: duration_ms,
        isBest: newBest && !queued,
        rpe,
        plannedSets: sessionSummary?.plannedSets,
        actualSets: sessionSummary?.actualSets,
        plannedReps: sessionSummary?.plannedReps,
        actualReps: sessionSummary?.actualReps,
        partial: sessionSummary?.partial,
      });
      if (queued) {
        setSavedHint("Auf diesem Gerät vorgemerkt – Bestwert nach Synchronisierung prüfen");
      } else if (newBest) {
        setBest(n);
        setBestStatus("loaded");
        setSavedHint(`Neuer Bestwert: ${n}`);
      } else {
        setSavedHint("Training gespeichert");
      }
      if (!finalization.uiDraftClosed) {
        setSavedHint(
          queued
            ? "Auf diesem Gerät vorgemerkt. Der lokale Entwurf konnte nicht sicher bereinigt werden."
            : "Training gespeichert. Der lokale Entwurf konnte nicht sicher bereinigt werden.",
        );
      }
      setManualInputValue("");
      setSession(null);
      if (!session) unplannedDraftRevision.current += 1;
    } finally {
      releaseSaveLock(saveOwner);
    }
  };

  const phase = session?.phase ?? null;
  const total = isPlanned && session ? summarizeWorkout(session).actualReps : count;
  const typing = useManual && manualEnabled;

  /** From the pause or from the start of a plan into the next set. */
  const beginSet = () => {
    setSession((s) => (s ? startWorkoutSet(s) : s));
    setNow(Date.now());
    if (useManual) return;
    setActive(true);
    setStartedAt(Date.now());
  };

  const typedStage = (
    <section className="training-session-stage" data-entry="">
      {demo(false)}
      <label htmlFor="manual-repetitions">Wie viele Liegestütze waren es?</label>
      <div className="training-session-count" role="group" aria-label="Wiederholungen anpassen">
        <button
          type="button"
          aria-label="Eine Wiederholung weniger"
          disabled={saving || !manualInput || manualInputError !== null || Number(manualInput) <= 0}
          onClick={() => updateManualInput(adjustManualCount(manualInput, -1))}
        >
          <Minus aria-hidden="true" />
        </button>
        <input
          id="manual-repetitions"
          aria-label="Anzahl der Liegestütze"
          type="number"
          inputMode="numeric"
          pattern="[0-9]*"
          min={0}
          max={1000}
          value={manualInput}
          aria-invalid={manualInputError !== null}
          aria-describedby="manual-save-hint"
          onChange={(e) => updateManualInput(e.target.value)}
          placeholder="—"
        />
        <button
          type="button"
          aria-label="Eine Wiederholung mehr"
          disabled={saving || manualInputError !== null || Number(manualInput) >= 1000}
          onClick={() => updateManualInput(adjustManualCount(manualInput, 1))}
        >
          <Plus aria-hidden="true" />
        </button>
      </div>
      <p id="manual-save-hint" aria-live="polite">
        {manualInputError ??
          (!manualInput || Number(manualInput) <= 0
            ? "Trage mindestens 1 Wiederholung ein."
            : "Noch nicht gespeichert.")}
      </p>
    </section>
  );

  const ring = (
    <>
      {phase !== "rest" &&
        phase !== "completed" &&
        demo(active || count > 0 || countdown !== null || phase === "paused")}
      {countdown !== null ? (
        <span key={countdown} className="training-session-ready" role="status">
          <span className="sr-only">Los in </span>
          {countdown}
        </span>
      ) : (
        <WorkoutRing
          active={active}
          beat={pop}
          count={count}
          goal={isPlanned ? plan.reps : null}
          best={bestStatus === "loaded" ? best : null}
          rest={restRemaining}
          restSeconds={plan.restSeconds}
          {...planResult}
        />
      )}
      {focused && active && (
        <span className="alo-workout-live tabular-nums">
          {formatTime(elapsed)}
          {!isHold && pace ? ` · ${pace.toFixed(0)} /min` : ""}
        </span>
      )}
      {canRace && !active && count === 0 && (
        <span className="training-session-hint">
          {ghost
            ? `Ghost-Modus: Dein bisheriger Satz mit ${ghost.marks.length} Wiederholungen`
            : "Ghost-Modus: Dein erster gezählter Satz wird zur persönlichen Vergleichszeit."}
        </span>
      )}
      {ghost && active && countdown === null && (
        <GhostTrack ghost={ghost} count={count} elapsed={elapsed} />
      )}
      <span className="training-session-hint">
        {countdown !== null
          ? "Geh in Position."
          : (planHint ??
            motivation ??
            (useCamera
              ? "Handy seitlich aufstellen, der ganze Körper muss gut zu sehen sein."
              : useManual
                ? "Mach deinen Satz und trage danach die Zahl ein."
                : !active && count === 0
                  ? cfg?.idleHint
                  : cfg?.activeHint))}
      </span>
      {motionError && <span role="alert">{motionError}</span>}
    </>
  );

  /** What the camera sees, over its own picture. */
  const cameraView = useCamera && (
    <>
      <video ref={videoRef} className="training-session-camera" playsInline muted />
      {cameraError ? (
        <span role="alert">
          Keine Kamera. Prüfe die Freigabe im Browser, oder trage deine Zahl selbst ein.
        </span>
      ) : (
        active && <span role="status">{cameraStatus}</span>
      )}
      {cameraReady && (
        <span className="training-session-form">
          {jointAngle !== null && (
            <span>
              {isPushup ? "Ellbogen" : "Knie"} {jointAngle}°{" "}
              {jointAngle >= 155
                ? "oben"
                : jointAngle <= (isPushup ? 85 : 100)
                  ? "unten"
                  : "unterwegs"}
            </span>
          )}
          {lastQuality && (
            <span>
              Form {formatDecimal(lastQuality.grade)} von 5
              {lastQuality.full ? "" : ", halbe Wiederholung"}
            </span>
          )}
          {formStats && <span>{formStats.cleanReps} sauber</span>}
          {liveCue && <strong>{liveCue}</strong>}
        </span>
      )}
    </>
  );

  /** The name of the surface that counts, read out in front of the count. */
  const surfaceName = (
    <span className="sr-only">
      {isPushup ? `Liegestütze · ${MODE_LABEL[pushMode]}` : exercise.name}{" "}
    </span>
  );

  const stage = summary ? (
    <WorkoutResult
      result={summary}
      exercise={isPushup ? "Liegestütze" : exercise.name}
      seconds={isHold}
      onAgain={resetAll}
    />
  ) : awaitingRpe ? (
    <EffortPanel
      title={session && phase !== "completed" ? "Bis hierher geschafft" : "Geschafft"}
      count={typing && !isPlanned ? Number(manualInput) : total}
      seconds={isHold}
      hint="Antippen speichert."
      // Rated repetitions and the sets of a plan have a place of their own to be put right.
      onCount={
        isPlanned || useCamera
          ? undefined
          : (value) => (useManual ? updateManualInput(String(value)) : setEngineCount(value))
      }
      onEffort={useManual ? saveManualWithRpe : saveWithRpe}
      onSkip={() => void (useManual ? saveManualWithRpe(null) : saveWithRpe(null))}
      back={{ label: useManual || isPlanned ? "Zurück" : "Weiter trainieren", onClick: goOn }}
      busy={saving}
    />
  ) : typing ? (
    typedStage
  ) : isTapDriven && !useManual ? (
    <button
      type="button"
      {...surfaceEvents}
      className="training-session-stage"
      data-running={active || countdown !== null || undefined}
      data-alo-still=""
    >
      {surfaceName}
      {ring}
    </button>
  ) : (
    <section
      className="training-session-stage"
      data-running={active || countdown !== null || undefined}
    >
      {surfaceName}
      {ring}
      {cameraView}
    </section>
  );

  const resting = phase === "rest";
  const waits = resting || phase === "paused";
  const planReady = !isPlanned || phase === "preparation";
  const actions = !summary && !awaitingRpe && (
    <div className="training-session-actions">
      {countdown !== null ? (
        <button type="button" className="training-session-main" onClick={() => setCountdown(null)}>
          Abbrechen
        </button>
      ) : waits ? (
        <button type="button" className="training-session-main" onClick={beginSet}>
          Fortsetzen
        </button>
      ) : phase === "completed" || (active && !isPlanned) ? (
        <button
          type="button"
          className="training-session-main"
          onClick={finish}
          aria-describedby="counted-save-hint"
          disabled={saving || total <= 0 || total > 1000 || editingCompletedSet !== null}
        >
          {saving ? "Speichere …" : isPlanned ? "Ergebnis speichern" : "Einheit speichern"}
        </button>
      ) : typing ? (
        <button
          type="button"
          className="training-session-main"
          onClick={submitManual}
          aria-describedby="manual-save-hint"
          disabled={saving || !canSubmitManual}
        >
          {saving ? "Speichere …" : isPlanned ? "Satz speichern" : "Einheit speichern"}
        </button>
      ) : useManual ? (
        <button type="button" className="training-session-main" onClick={beginSet}>
          Satz starten
        </button>
      ) : active ? (
        <button
          type="button"
          className="training-session-main"
          onClick={() => {
            setSession((s) => (s ? finishWorkoutSet(s, Date.now()) : s));
            setActive(false);
            setStartedAt(null);
            observedCount.current = 0;
            resetEngine();
          }}
        >
          Satz abschließen
        </button>
      ) : (
        !isTapDriven &&
        planReady && (
          <button type="button" className="training-session-main" onClick={start}>
            Starten
          </button>
        )
      )}
      {active && count === 0 && (
        <p id="counted-save-hint">
          Speichern geht ab {isHold ? "der ersten Sekunde" : "der ersten Wiederholung"}.
        </p>
      )}
      <div className="training-session-row">
        {resting && (
          <button
            type="button"
            onClick={() => setSession((s) => (s ? extendWorkoutRest(s, 30) : s))}
          >
            +30 Sek.
          </button>
        )}
        {active && count > 0 && (
          <button
            type="button"
            onClick={() => {
              decrement();
              setSession((s) => (s ? undoWorkoutRep(s) : s));
            }}
          >
            Korrigieren −1
          </button>
        )}
        {isPlanned && phase === "active" && (
          <button
            type="button"
            onClick={() => {
              setActive(false);
              setStartedAt(null);
              setSession((s) => (s ? pauseWorkout(s) : s));
            }}
          >
            Pausieren
          </button>
        )}
      </div>
      <div className="training-session-links">
        {isPlanned && phase !== "completed" && total > 0 && (
          <button type="button" disabled={saving} onClick={finish}>
            Teiltraining speichern
          </button>
        )}
        {/* While it counts, this waits behind "Details": one wrong tap would lose the set. */}
        {(isPlanned ? total > 0 || phase !== "preparation" : active || count > 0) &&
          (!focused || !active || count === 0) && (
            <button type="button" disabled={saving} onClick={resetAll}>
              Verwerfen
            </button>
          )}
      </div>
    </div>
  );

  return (
    <main
      className="training-session"
      data-training-focus={focused}
      data-phase={summary ? "done" : awaitingRpe ? "effort" : active ? "active" : "idle"}
      {...exerciseTone(exerciseId)}
    >
      {trainingHead()}
      {stage}
      <div className="training-session-side">
        {savedHint && (
          <p className="training-session-note" role="status">
            {savedHint}
          </p>
        )}
        {actions}
        {summary && (
          <Link to="/training" className="training-session-second">
            Zum Trainingsüberblick
          </Link>
        )}
        <div className="training-session-more">
          {completedSets}
          {canFilm && !isPushup && !useCamera && !active && !summary && !awaitingRpe && (
            <button
              type="button"
              className="training-session-second"
              onClick={() =>
                navigate({
                  to: "/workout/$exerciseId",
                  params: { exerciseId },
                  search: { ...search, mode: "camera" },
                })
              }
            >
              Mit Kamera zählen und Form prüfen
            </button>
          )}
          {useCamera && !active && !summary && (
            <div className="training-session-tip">
              <strong>Die Kamera zählt mit</strong> Dein Bild bleibt auf diesem Gerät.{" "}
              {isPushup
                ? "Schulter, Ellbogen, Handgelenk, Hüfte und Knie müssen zu sehen sein."
                : "Stell das Handy etwa zwei Meter seitlich von dir auf. Schulter, Hüfte, Knie und Knöchel müssen zu sehen sein. Bewertet werden Tiefe, Oberkörper und Tempo."}{" "}
              Die Erkennung kann Wiederholungen übersehen oder falsch zählen. Die Formbewertung ist
              nur eine Kamera-Schätzung und keine medizinische Beurteilung. Bewege dich nur im für
              dich angenehmen Bereich.
              <details>
                <summary>Was dabei geladen wird</summary>
                Beim Start lädt Alo die Erkennung von jsDelivr und ihr Modell von Google Cloud, dann
                fragt dein Browser nach der Kamera. Video und Einzelbilder werden weder gespeichert
                noch übertragen.
              </details>
              <button
                type="button"
                className="training-session-second"
                onClick={() =>
                  navigate({
                    to: "/workout/$exerciseId",
                    params: { exerciseId },
                    search: { ...search, mode: "manual" },
                  })
                }
              >
                Ohne Kamera eintragen
              </button>
            </div>
          )}
          <section className="alo-training-stats" aria-label="Deine Werte">
            {!useManual && <Stat label="Zeit" value={formatTime(elapsed)} />}
            {!useManual && !isHold && (
              <Stat label="Tempo" value={pace ? pace.toFixed(0) : "—"} unit="/min" />
            )}
            <Stat
              label="Bestwert"
              value={bestStatValue}
              unit={
                best !== null && bestStatus === "loaded"
                  ? workoutCountUnit(exercise.unit)
                  : undefined
              }
            />
            <Stat label="Zuletzt" value={latestStatValue} unit={latestStatUnit} />
          </section>
          {isPlanned && (
            <p className="training-session-tip" data-detail="">
              {plan.title && <strong>{plan.title}</strong>} Welche Sätze zum Plan gehören, merkt
              sich nur dieses Gerät.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div data-studio-stat={label}>
      <span>{label}</span>
      <strong>
        {value} {unit && <small>{unit}</small>}
      </strong>
    </div>
  );
}
