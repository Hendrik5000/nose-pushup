import "@/components/health/health-motion.css";
import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { progressState } from "@/lib/alo-ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LoadProblem } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { pageKeeper, recallPage } from "@/lib/page-memory";
import type { ExerciseMeta } from "@/lib/exercises";
import { onlyFavoriteExercises } from "@/lib/exercise-catalog";
import { getFavoriteExercises } from "@/lib/extra-features";
import { levelProgress } from "@/lib/level";
import {
  getQuickStartPlan,
  getDashboardRecommendation,
  getSmartReminder,
  getWeeklyProgress,
} from "@/lib/workout-plans";
import {
  countTrainingDayReps,
  countTrainingWeekSessions,
  getTrainingWeekBounds,
  localDateKey,
  sumTrainingWeekReps,
} from "@/lib/training-dates";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { AiCoachCard } from "@/components/AiCoachCard";
import { WeekPlanCard } from "@/components/WeekPlanCard";
import { ChallengesPanel } from "@/components/ChallengesPanel";
import { FriendActivity } from "@/components/FriendActivity";
import { WorkoutHistory } from "@/components/WorkoutHistory";
import { ReadinessSummary } from "@/components/ReadinessCard";
import { GymPartnerPanel } from "@/components/GymPartnerPanel";
import { useReadiness } from "@/hooks/useReadiness";
import { MicroChallengeCard } from "@/components/MicroChallengeCard";
import { DailyGoalEditor } from "@/components/DailyGoalEditor";
import { StreakFreezeCard } from "@/components/StreakFreezeCard";
import { liveStreak, STREAK_COLUMNS, type StreakColumns } from "@/lib/training-streak";
import { RecoveryCalendar } from "@/components/RecoveryCalendar";
import { WeeklyReview } from "@/components/WeeklyReview";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import { FavoriteStar } from "@/components/FavoriteStar";
import { DailyBriefingCard } from "@/components/DailyBriefingCard";
import { QuickActionsBar } from "@/components/QuickActionsBar";
import { MoodCheckin } from "@/components/MoodCheckin";
import { ToolRow } from "@/components/tools/ToolRow";
import { WaterTracker } from "@/components/WaterTracker";
import { WorkoutNotesPanel } from "@/components/WorkoutNotesPanel";
import { WeeklyVolumeCard } from "@/components/WeeklyVolumeCard";
import { DashboardNewsCard } from "@/components/DashboardNewsCard";
import { DashboardGamesCard } from "@/components/DashboardGamesCard";
import { DashboardNexusCard } from "@/components/DashboardNexusCard";
import { DashboardBattleCard } from "@/components/DashboardBattleCard";
import { DashboardDayStatsCard } from "@/components/DashboardDayStatsCard";
import { DashboardTasksCard } from "@/components/DashboardTasksCard";
import { DashboardWeekCard } from "@/components/DashboardWeekCard";
import { DashboardTimetableCard } from "@/components/DashboardTimetableCard";
import { DashboardSuggestionsCard } from "@/components/DashboardSuggestionsCard";
import { DashboardGrid } from "@/components/dashboard/DashboardGrid";
import type { DashboardWidgetRender, WidgetId, WidgetSize } from "@/lib/dashboard-layout";
import { SportSectionLabel } from "@/components/SportPageIntro";
import {
  Activity,
  ArrowUpRight,
  Camera,
  Dumbbell,
  Flame,
  Footprints,
  Hand,
  HeartPulse,
  ScanFace,
  Target,
  Trophy,
  Zap,
} from "lucide-react";

import type { User } from "@supabase/supabase-js";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { TrainingActionsSidebar } from "@/components/training/TrainingActionsSidebar";
import { lazyPart } from "@/components/alo/lazy-part";
import { SocialArea } from "@/components/social/SocialArea";

const ActivityFeed = lazyPart(() =>
  import("@/components/social/ActivityFeed").then((part) => part.ActivityFeed),
);
const CoopChallenges = lazyPart(() =>
  import("@/components/social/CoopChallenges").then((part) => part.CoopChallenges),
);

type Profile = StreakColumns & {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  best_count: number;
  personal_bests: Record<string, number>;
  xp: number;
  level: number;
  longest_streak: number;
  daily_goal: number;
};

type PushMode = "nose" | "manual" | "camera";

const PROFILE_COLS = `id, display_name, avatar_url, best_count, personal_bests, xp, level, longest_streak, daily_goal, ${STREAK_COLUMNS}`;

/** What the server knows about today; null where it could not be read. */
type TrainingDay = {
  exercises: ExerciseMeta[] | null;
  profile: Profile | null;
  steps: number | null;
  workouts: { count: number; created_at: string }[] | null;
};

export function TrainingDashboard({ user }: { user: User }) {
  const [exercises, setExercises] = useState<ExerciseMeta[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userId, setUserId] = useState<string | null>(user.id);
  const [todayReps, setTodayReps] = useState(0);
  const [todaySteps, setTodaySteps] = useState(0);
  const [hasTodayData, setHasTodayData] = useState(false);
  const [workoutAvailable, setWorkoutAvailable] = useState(true);
  const [hasWorkoutData, setHasWorkoutData] = useState(false);
  const [weekReps, setWeekReps] = useState<number | null>(null);
  const [weekSessions, setWeekSessions] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [mode, setMode] = useState<PushMode>("nose");
  const [routineMode, setRoutineMode] = useState<"push" | "strength" | "mobility">("push");
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [gymOpenedFor, setGymOpenedFor] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState(() => getFavoriteExercises());

  const accountId = user.id;
  const initialDisplayName =
    (user.user_metadata?.display_name as string | undefined) ??
    (user.is_anonymous ? "Gast" : (user.email?.split("@")[0] ?? null));

  useEffect(() => {
    let active = true;
    setExercises([]);
    setProfile(null);
    setUserId(accountId);
    setTodayReps(0);
    setTodaySteps(0);
    setHasTodayData(false);
    setWorkoutAvailable(true);
    setHasWorkoutData(false);
    setWeekReps(null);
    setWeekSessions(0);
    setLoading(true);
    setFailed(false);
    const now = new Date();
    const today = localDateKey(now);
    const memorySlot = `training:${accountId}:${today}`;
    const show = ({ exercises, profile, steps, workouts }: TrainingDay) => {
      if (exercises) setExercises(exercises);
      if (profile) setProfile(profile);
      setWorkoutAvailable(!!workouts);
      setHasTodayData(
        !!workouts?.some(
          (row) => !!row.created_at && localDateKey(new Date(row.created_at)) === today,
        ),
      );
      setHasWorkoutData(!!workouts?.length);
      setTodayReps(countTrainingDayReps(workouts ?? [], now));
      if (steps !== null) setTodaySteps(steps);
      setWeekReps(workouts ? sumTrainingWeekReps(workouts, now) : null);
      setWeekSessions(workouts ? countTrainingWeekSessions(workouts, now) : 0);
      setLoading(false);
    };
    const before = recallPage<TrainingDay>(memorySlot);
    if (before) show(before);
    const keep = pageKeeper(memorySlot);
    const load = async () => {
      const week = getTrainingWeekBounds(now);
      const [{ data: ex, error: exercisesError }, stored, { data: he }, workouts] =
        await Promise.all([
          supabase.from("exercises").select("*").order("sort_order"),
          supabase.from("profiles").select(PROFILE_COLS).eq("id", accountId).maybeSingle(),
          supabase
            .from("health_entries")
            .select("steps")
            .eq("user_id", accountId)
            .eq("day", today)
            .maybeSingle(),
          supabase
            .from("workouts")
            .select("count, created_at")
            .eq("user_id", accountId)
            .eq("exercise_id", "pushup")
            .gte("created_at", week.startInclusive)
            .lt("created_at", week.endExclusive),
        ]);
      if (!active) return;
      let { data: prof, error: profileError } = stored;
      // Only an answer without a row means a new account; after a failed read nobody knows.
      if (!prof && !profileError) {
        const created = await supabase
          .from("profiles")
          .insert({
            id: accountId,
            display_name: initialDisplayName,
          })
          .select(PROFILE_COLS)
          .maybeSingle();
        if (!active) return;
        ({ data: prof, error: profileError } = created);
      }
      const raw = prof as unknown as
        | (Omit<Profile, "personal_bests"> & { personal_bests: Record<string, number> | null })
        | null;
      const day: TrainingDay = {
        exercises: ex as ExerciseMeta[] | null,
        profile: raw && { ...raw, personal_bests: raw.personal_bests ?? {} },
        steps: he ? (he.steps ?? 0) : null,
        workouts: workouts.error ? null : (workouts.data ?? []),
      };
      const unread = !!(exercisesError || profileError || workouts.error);
      if (!unread) keep(day);
      show(day);
      setFailed(unread);
    };
    load().catch(() => {
      if (!active) return;
      setWorkoutAvailable(false);
      setFailed(true);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [accountId, initialDisplayName, loadAttempt]);

  useEffect(() => {
    if (!failed) return;
    const again = () => setLoadAttempt((attempt) => attempt + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [failed]);

  const lp = useMemo(() => levelProgress(profile?.xp ?? 0), [profile?.xp]);
  const runningStreak = liveStreak(profile);
  const streak = runningStreak.days;
  const readinessData = useReadiness({ userId: user.id, streak });
  const { readiness } = readinessData;
  const goal = profile?.daily_goal || 50;
  const todayProgress = progressState(loading, workoutAvailable, hasTodayData, todayReps);
  const goalPct = Math.min(1, todayReps / goal);
  const pushupBest = profile?.personal_bests?.pushup ?? profile?.best_count ?? 0;
  const otherExercises = exercises.filter((e) => e.id !== "pushup");
  const visibleOtherExercises = onlyFavoriteExercises(
    otherExercises,
    favoriteIds,
    showOnlyFavorites,
  );
  const quickStart = getQuickStartPlan({
    best: pushupBest,
    todayReps,
    streak,
    goal,
  });
  const pushupEx = exercises.find((e) => e.id === "pushup");
  const dateLabel = new Date().toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const weeklyTarget = goal * 7;
  const weeklyProgress =
    weekReps == null ? null : getWeeklyProgress({ weekReps, target: weeklyTarget });
  const recommendation = getDashboardRecommendation({
    plan: quickStart,
    readinessAvailable: readiness?.available ?? false,
    readinessLabel: readiness?.label,
    readinessLevel: readiness?.level,
  });
  // Without the account's own numbers the plan is a general start, not "your first" one.
  const planIsPersonal = !!profile && workoutAvailable;
  const planHeadline = planIsPersonal
    ? recommendation.headline
    : loading
      ? "Dein Plan wird geladen …"
      : "Allgemeiner Einstiegsplan";
  const reminder = getSmartReminder({ todayReps, goal, streak });
  const routineConfig = {
    push: {
      label: "Drücktraining für den Oberkörper",
      sets: quickStart.sets,
      reps: quickStart.reps,
      rest: quickStart.rest_s,
    },
    strength: {
      label: "Ganzkörper-Krafttraining",
      sets: 3,
      reps: 12,
      rest: 50,
    },
    mobility: { label: "Mobilitätstraining", sets: 2, reps: 30, rest: 35 },
  } as const;
  const routine = routineConfig[routineMode];

  const goalEditor = profile && (
    <DailyGoalEditor
      userId={user.id}
      goal={goal}
      onSaved={(daily_goal) =>
        setProfile((current) => (current ? { ...current, daily_goal } : current))
      }
    />
  );

  const wrap = (node: ReactNode, size: WidgetSize) => (
    <div className={size === "sm" ? "[&>section]:mt-0 [&>div]:mt-0" : "[&>section]:mt-0"}>
      {node}
    </div>
  );

  const renderWidgetBody = (id: WidgetId, size: WidgetSize): ReactNode => {
    switch (id) {
      case "trainingProgress":
        return wrap(
          <section
            className="training-progress rounded-3xl border border-border bg-card/60 p-4"
            aria-label="Trainingsfortschritt"
          >
            <h2 className="text-sm font-semibold">Dein Fortschritt</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Tagesziel · Liegestütze</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">
                  {todayProgress.measured ? `${todayReps} / ${goal}` : todayProgress.label}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Trainingsserie</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">
                  {!profile ? "—" : `${streak} ${streak === 1 ? "Tag" : "Tage"}`}
                </dd>
              </div>
            </dl>
            {todayProgress.measured && (
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
                role="meter"
                aria-label="Tagesziel-Fortschritt"
                aria-valuemin={0}
                aria-valuemax={goal}
                aria-valuenow={Math.min(todayReps, goal)}
              >
                <div
                  data-fill
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${goalPct * 100}%` }}
                />
              </div>
            )}
            <div className="mt-4 border-t border-border pt-4" aria-live="polite">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">Diese Woche</h3>
                <span className="text-xs font-medium tabular-nums">
                  {weekReps == null
                    ? "Daten nicht verfügbar"
                    : !hasWorkoutData
                      ? "Noch keine Daten"
                      : `${weekReps} / ${weeklyTarget} Wiederholungen`}
                </span>
              </div>
              {weekReps != null && hasWorkoutData && (
                <>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {weekSessions}{" "}
                    {weekSessions === 1 ? "Liegestütz-Eintrag" : "Liegestütz-Einträge"} gespeichert
                  </p>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"
                    role="meter"
                    aria-label="Wochenziel-Fortschritt"
                    aria-valuemin={0}
                    aria-valuemax={weeklyTarget}
                    aria-valuenow={Math.min(weekReps, weeklyTarget)}
                  >
                    <div
                      data-fill
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.min(100, Math.round((weekReps / Math.max(weeklyTarget, 1)) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{weeklyProgress?.message}</p>
                </>
              )}
              <details className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                <summary className="cursor-pointer">So wird gezählt</summary>
                <p className="mt-1">
                  Gezählt werden gespeicherte Liegestütz-Wiederholungen ab Montag 00:00 deiner
                  lokalen Zeitzone. Maßgeblich ist der Zeitpunkt des Trainingsspeicherns; offline
                  vorgemerkt behält dieses Datum. Das Wochenziel entspricht 7 × Tagesziel:{" "}
                  {weeklyTarget} Wiederholungen.
                </p>
              </details>
            </div>
          </section>,
          size,
        );

      case "readiness":
        return wrap(<ReadinessSummary {...readinessData} />, size);
      case "briefing":
        return wrap(<DailyBriefingCard streak={streak} todayReps={todayReps} goal={goal} />, size);
      case "quickActions":
        return wrap(<QuickActionsBar />, size);
      case "mood":
        return wrap(<MoodCheckin />, size);
      case "water":
        return wrap(<WaterTracker />, size);
      case "notes":
        return wrap(<WorkoutNotesPanel />, size);
      case "microChallenge":
        return wrap(
          <MicroChallengeCard
            userId={userId}
            pushupBest={pushupBest}
            dailyGoal={goal}
            todayReps={todayReps}
            streak={streak}
            readinessLevel={readiness?.available ? readiness.level : "yellow"}
            plankBest={profile?.personal_bests?.plank}
            bonusReady={!!profile}
          />,
          size,
        );
      case "streakFreeze":
        return wrap(<StreakFreezeCard streak={runningStreak} />, size);
      case "recoveryCal":
        return wrap(<RecoveryCalendar userId={userId} />, size);
      case "statsRing":
        return wrap(
          <section className="rounded-3xl border border-border bg-card/60 p-5 backdrop-blur">
            <details className="alo-stat-details">
              <summary>Bestwert, Schritte & Level · Details öffnen</summary>
              <div className="mt-3 space-y-2.5">
                <RingRow icon="🏆" label="Bestwert" value={profile ? `${pushupBest}` : "—"} />
                <RingRow
                  icon="👟"
                  label="Schritte"
                  value={todaySteps ? todaySteps.toLocaleString("de-DE") : "—"}
                />
              </div>

              <div className="mt-5 border-t border-border pt-4">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold">
                    Level {lp.level} · {lp.title}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {lp.xp.toLocaleString("de-DE")} XP
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    data-fill
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${lp.progress * 100}%` }}
                  />
                </div>
              </div>
            </details>
          </section>,
          size,
        );
      case "reminder":
        return wrap(
          <section className="rounded-3xl border border-border bg-card/60 p-4">
            <div className="text-xs text-muted-foreground">Trainingshinweis</div>
            <div className="mt-2 text-sm font-semibold">{reminder.title}</div>
            <p className="mt-1 text-xs text-muted-foreground">{reminder.text}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {weeklyProgress
                ? `Woche: ${weeklyProgress.weekReps} / ${weeklyProgress.target} Wiederholungen (${weeklyProgress.percent} %)`
                : "Wochenfortschritt noch nicht verfügbar."}
            </p>
          </section>,
          size,
        );
      case "miniBlock":
        return wrap(
          <section className="rounded-3xl border border-border bg-card/60 p-4">
            <div className="text-xs text-muted-foreground">Mini-Block · {routine.label}</div>
            <div className="mt-2 flex gap-2">
              {(["push", "strength", "mobility"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={routineMode === type}
                  onClick={() => setRoutineMode(type)}
                  className={`flex-1 rounded-xl border px-2 py-2 text-xs font-medium ${
                    routineMode === type ? "border-primary bg-primary/15" : "border-border"
                  }`}
                >
                  {type === "push"
                    ? "Drücken"
                    : type === "strength"
                      ? "Krafttraining"
                      : "Mobilität"}
                  {routineMode === type ? " · gewählt" : ""}
                </button>
              ))}
            </div>
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: "pushup" }}
              search={{
                mode,
                sets: routine.sets,
                reps: routine.reps,
                rest_s: routine.rest,
                title: routine.label,
              }}
              className="mt-3 flex w-full items-center justify-center rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
            >
              Mini-Block starten →
            </Link>
          </section>,
          size,
        );
      case "tiles":
        return wrap(
          <section className="grid grid-cols-3 gap-2">
            <Tile to="/chat" icon="💬" label="Chat" />
            <Tile to="/health" icon="💚" label="Gesundheit" />
            <Tile to="/ai" icon="✦" label="Super-KI" />
            <Tile to="/programs" icon="📋" label="Programme" />
            <Tile to="/battle" icon="⚔️" label="Wettkampf" />
            <Tile to="/calisthenics" icon="🤸" label="Calisthenics" />
          </section>,
          size,
        );
      case "pushupHero":
        return wrap(
          <section className="rounded-3xl border border-border bg-card/50 p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs text-primary">Haupt-Übung</div>
                <h2 className="mt-1 text-3xl font-bold">Liegestütze</h2>
              </div>
              <EmojiIcon value={pushupEx?.icon ?? "💪"} className="h-10 w-10" />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <ModeChip
                active={mode === "nose"}
                onClick={() => setMode("nose")}
                icon="👃"
                label="Nase"
              />
              <ModeChip
                active={mode === "manual"}
                onClick={() => setMode("manual")}
                icon="👆"
                label="Manuell"
              />
              <ModeChip
                active={mode === "camera"}
                onClick={() => setMode("camera")}
                icon="📷"
                label="Kamera"
              />
            </div>
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: "pushup" }}
              search={{ mode }}
              className="mt-4 flex w-full items-center justify-center rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground"
            >
              Workout starten →
            </Link>
          </section>,
          size,
        );
      case "weekPlan":
        return wrap(<WeekPlanCard />, size);
      case "weeklyReview":
        return wrap(<WeeklyReview userId={userId} streak={streak} />, size);
      case "weeklyVolume":
        return userId ? wrap(<WeeklyVolumeCard userId={userId} />, size) : null;
      case "news":
        return userId ? wrap(<DashboardNewsCard userId={userId} />, size) : null;
      case "games":
        return wrap(<DashboardGamesCard />, size);
      case "nexus":
        return userId ? wrap(<DashboardNexusCard userId={userId} />, size) : null;
      case "battleStats":
        return userId ? wrap(<DashboardBattleCard userId={userId} />, size) : null;
      case "dayStats":
        return userId ? wrap(<DashboardDayStatsCard userId={userId} />, size) : null;
      case "timetable":
        return userId ? wrap(<DashboardTimetableCard userId={userId} />, size) : null;
      case "suggestions":
        return userId ? wrap(<DashboardSuggestionsCard userId={userId} />, size) : null;
      case "tasks":
        return userId ? wrap(<DashboardTasksCard userId={userId} />, size) : null;
      case "week":
        return userId ? wrap(<DashboardWeekCard userId={userId} />, size) : null;
      case "aiCoach":
        return wrap(<AiCoachCard />, size);
      case "challenges":
        return userId
          ? wrap(
              <>
                <ChallengesPanel userId={userId} />
                <SocialArea>
                  <CoopChallenges key={userId} userId={userId} />
                </SocialArea>
              </>,
              size,
            )
          : null;
      case "friends":
        return userId
          ? wrap(
              <>
                <FriendActivity userId={userId} />
                <SocialArea>
                  <ActivityFeed key={userId} userId={userId} />
                </SocialArea>
              </>,
              size,
            )
          : null;
      case "history":
        return userId ? wrap(<WorkoutHistory userId={userId} />, size) : null;
      case "exercises":
        return wrap(
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">Weitere Übungen</h2>
              <button
                type="button"
                aria-pressed={showOnlyFavorites}
                onClick={() => setShowOnlyFavorites((enabled) => !enabled)}
                className="min-h-11 rounded-xl border border-border px-3 text-xs font-medium"
              >
                {showOnlyFavorites ? "Alle Übungen" : "Nur Favoriten"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {loading && (
                <div className="col-span-full rounded-2xl border border-border p-6 text-center text-sm text-muted-foreground">
                  Lade…
                </div>
              )}
              {visibleOtherExercises.map((ex) => {
                const best = profile?.personal_bests?.[ex.id] ?? 0;
                return (
                  <Link
                    key={ex.id}
                    to="/workout/$exerciseId"
                    params={{ exerciseId: ex.id }}
                    className="flex flex-col gap-1 rounded-2xl border border-border bg-card/50 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <EmojiIcon value={ex.icon} className="h-7 w-7" />
                      <FavoriteStar exerciseId={ex.id} onChange={setFavoriteIds} />
                    </div>
                    <span className="text-sm font-semibold">{ex.name}</span>
                    <span className="text-xs text-muted-foreground">
                      Bestwert {profile ? best : "—"}
                    </span>
                  </Link>
                );
              })}
              {!loading && showOnlyFavorites && visibleOtherExercises.length === 0 && (
                <p className="col-span-full rounded-2xl border border-border p-4 text-center text-xs text-muted-foreground">
                  Noch keine weiteren Übungen als Favorit markiert.
                </p>
              )}
            </div>
          </section>,
          size,
        );
      default:
        return null;
    }
  };

  const renderWidget = (id: WidgetId, size: WidgetSize): DashboardWidgetRender<ReactNode> => {
    const body = renderWidgetBody(id, size);
    return { body, hasRenderableContent: body !== null && body !== undefined };
  };

  return (
    <main className="alo-tablet-home-page alo-training-page relative mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-3 pt-4 pb-24 sm:px-5 sm:pt-6">
      <AppPageHeader title="Training" subtitle="Dein Tag und dein Gym" />
      <div className="grid fit-layout min-w-0 gap-7 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start">
        <HomeAppMenuSidebar
          ariaLabel="Training"
          className="min-w-0 rounded-2xl border border-border/60 bg-card/60 p-4 lg:sticky lg:top-6"
        >
          <TrainingActionsSidebar activePage="training" />
        </HomeAppMenuSidebar>
        <div className="min-w-0">
          <div className="sport-only sport-dashboard-welcome">
            <div>
              <div className="sport-eyebrow">
                <span aria-hidden="true" />
                {dateLabel}
              </div>
              <h2 className="sport-dashboard-title">Heute trainieren</h2>
              <p className="sport-dashboard-subtitle">
                Hallo {profile?.display_name || "Athlet"}. Dein Plan und dein Fortschritt auf einen
                Blick.
              </p>
            </div>
          </div>
          {failed && (
            <LoadProblem className="mb-4" onRetry={() => setLoadAttempt((attempt) => attempt + 1)}>
              Dein Trainingsstand konnte nicht geladen werden. Trainieren kannst du trotzdem.
            </LoadProblem>
          )}
          <SportSectionLabel number="01">Dein Plan heute</SportSectionLabel>
          <section
            className="sport-only training-hero rounded-2xl bg-card p-3 sm:p-5"
            aria-labelledby="sport-today-plan-title"
          >
            <div className="sport-hero-heading">
              <div className="sport-hero-mark">
                <Dumbbell aria-hidden="true" />
                {recommendation.title}
              </div>
              <h2 id="sport-today-plan-title">{planHeadline}</h2>
              {goalEditor}
              <p>
                Dein Fokus: Liegestütze. Ein klarer Plan, saubere Wiederholungen, echter
                Fortschritt.
              </p>
            </div>
            <div className="training-plan-metrics grid grid-cols-3 gap-2 text-center">
              <PlanMetric label="Sätze" value={recommendation.sets} />
              <PlanMetric label="Wdh. je Satz" value={recommendation.reps} />
              <PlanMetric label="Pause" value={`${recommendation.rest_s} s`} />
            </div>
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: "pushup" }}
              search={{
                mode,
                sets: recommendation.sets,
                reps: recommendation.reps,
                rest_s: recommendation.rest_s,
                title: recommendation.title,
              }}
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-4 text-sm font-semibold text-primary-foreground"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              {recommendation.recoveryDay ? "Leichte Einheit starten" : "Training starten"}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <label className="alo-counting-select">
              <span>Zählen</span>
              <select
                aria-label="Zählmethode auswählen"
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="nose">Nase</option>
                <option value="manual">Manuell</option>
                <option value="camera">Kamera</option>
              </select>
            </label>
            <div className="sport-counting-group" role="group" aria-label="Zählmethode">
              <ModeChip
                active={mode === "nose"}
                onClick={() => setMode("nose")}
                icon="👃"
                label="Nase"
              />
              <ModeChip
                active={mode === "manual"}
                onClick={() => setMode("manual")}
                icon="✍️"
                label="Manuell"
              />
              <ModeChip
                active={mode === "camera"}
                onClick={() => setMode("camera")}
                icon="📷"
                label="Kamera"
              />
            </div>
            <details className="text-xs text-muted-foreground">
              <AloDisclosureSummary title="Plan und Zählmethoden erklärt" />
              <p className="mt-2 leading-relaxed">{recommendation.detail}</p>
              <p className="mt-2">{recommendation.readinessNote}</p>
              <p className="mt-2">
                Nasenmodus: Tippe den Zähler mit der Nase an. Kamera zählt automatisch; manuell
                erfasst du selbst.
              </p>
              {planIsPersonal && (
                <PlanGoalNote
                  sets={recommendation.sets}
                  reps={recommendation.reps}
                  plannedReps={recommendation.plannedReps}
                  goal={goal}
                />
              )}

              <p className="alo-mobile-plan-context mt-2">
                Dein Fokus: Liegestütze. Ein klarer Plan, saubere Wiederholungen, echter
                Fortschritt.
              </p>
              {weekReps === 0 && todayReps === 0 && (
                <p className="mt-2">Starte entspannt – saubere Technik geht vor Tempo.</p>
              )}
            </details>
          </section>
          <SportSectionLabel number="02">Finde deinen Fokus</SportSectionLabel>
          <nav className="sport-only sport-shortcuts" aria-label="Trainingsbereiche">
            <Link to="/exercises" className="sport-shortcut">
              <Dumbbell aria-hidden="true" />
              <span>
                Alle Übungen
                <ArrowUpRight aria-hidden="true" />
              </span>
            </Link>
            <Link to="/programs" className="sport-shortcut">
              <Target aria-hidden="true" />
              <span>
                Programme
                <ArrowUpRight aria-hidden="true" />
              </span>
            </Link>
            <Link to="/calisthenics" className="sport-shortcut">
              <Activity aria-hidden="true" />
              <span>
                Calisthenics
                <ArrowUpRight aria-hidden="true" />
              </span>
            </Link>
            <Link to="/health" className="sport-shortcut">
              <HeartPulse aria-hidden="true" />
              <span>
                Gesundheit
                <ArrowUpRight aria-hidden="true" />
              </span>
            </Link>
          </nav>
          <section
            className="classic-only training-hero mt-3 rounded-2xl bg-card p-3 sm:p-5"
            aria-labelledby="today-plan-title"
          >
            <div className="text-xs font-semibold text-primary">Trainingsplan · heute</div>
            <h2 id="today-plan-title" className="mt-2 text-2xl font-bold">
              {planHeadline}
            </h2>
            {goalEditor}
            <div className="training-plan-metrics mt-4 grid grid-cols-3 gap-2 text-center">
              <PlanMetric label="Sätze" value={recommendation.sets} />
              <PlanMetric label="Wdh. je Satz" value={recommendation.reps} />
              <PlanMetric label="Pause" value={`${recommendation.rest_s} s`} />
            </div>
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: "pushup" }}
              search={{
                mode,
                sets: recommendation.sets,
                reps: recommendation.reps,
                rest_s: recommendation.rest_s,
                title: recommendation.title,
              }}
              className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl bg-primary px-4 py-4 text-base font-semibold text-primary-foreground"
            >
              {recommendation.recoveryDay
                ? "Leichte Einheit (optional) →"
                : "Training nach Plan starten →"}
            </Link>
            <div
              className="alo-counting-options mt-3 grid grid-cols-3 gap-2"
              aria-label="Zählmethode"
            >
              <ModeChip
                active={mode === "nose"}
                onClick={() => setMode("nose")}
                icon="👃"
                label="Nase"
              />
              <ModeChip
                active={mode === "manual"}
                onClick={() => setMode("manual")}
                icon="✍️"
                label="Manuell"
              />
              <ModeChip
                active={mode === "camera"}
                onClick={() => setMode("camera")}
                icon="📷"
                label="Kamera"
              />
            </div>
            <details className="mt-3 text-xs text-muted-foreground">
              <AloDisclosureSummary title="Plan und Zählmethoden erklärt" />
              <p className="mt-2 leading-relaxed">{recommendation.detail}</p>
              <p className="mt-2">{recommendation.readinessNote}</p>
              <p className="mt-2">
                Nasenmodus: Tippe den Zähler mit der Nase an. Kamera zählt automatisch; manuell
                erfasst du selbst.
              </p>
              {planIsPersonal && (
                <PlanGoalNote
                  sets={recommendation.sets}
                  reps={recommendation.reps}
                  plannedReps={recommendation.plannedReps}
                  goal={goal}
                />
              )}

              {weekReps === 0 && todayReps === 0 && (
                <p className="mt-2">Starte entspannt – saubere Technik geht vor Tempo.</p>
              )}
            </details>
          </section>

          <details
            key={user.id}
            className="mt-4"
            onToggle={(event) => {
              if (event.currentTarget.open && user.is_anonymous !== true) setGymOpenedFor(user.id);
            }}
          >
            <AloDisclosureSummary title="Zu zweit trainieren" meta="Gym ansehen" />
            {user.is_anonymous !== true ? (
              gymOpenedFor === user.id && <GymPartnerPanel />
            ) : (
              <div className="space-y-2 px-2 pb-3 text-sm text-muted-foreground">
                <p>
                  Für gemeinsames Training braucht ihr beide ein eigenes Alo-Konto. Solo geht auch
                  als Gast.
                </p>
                <Link
                  to="/auth"
                  className="inline-flex min-h-11 items-center font-semibold text-foreground underline"
                >
                  Anmelden oder Konto erstellen
                </Link>
              </div>
            )}
            <p className="px-2 pb-3 text-xs text-muted-foreground">
              Dein Verlauf bleibt von den Daten deiner Trainingspartner getrennt.
            </p>
          </details>

          <section className="alo-home-intro" aria-label="Deine Alo-Bereiche">
            <button
              type="button"
              className="alo-fold"
              onClick={() => window.dispatchEvent(new CustomEvent("alo-open", { detail: "today" }))}
            >
              Deinen Tag überblicken
            </button>
            <details className="alo-home-areas alo-fold">
              <summary>Mira, Nexus & Training öffnen</summary>
              <div className="alo-home-portals">
                <Link
                  to="/workout/$exerciseId"
                  params={{ exerciseId: "pushup" }}
                  search={{
                    mode: "nose",
                    sets: 3,
                    reps: 8,
                    rest_s: 60,
                    title: "Liegestütztraining",
                  }}
                  className="rounded-2xl border border-primary/40 bg-primary/10 p-4 transition hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="text-xs font-semibold text-primary">01 · Training</span>
                  <h2 className="mt-1 text-lg font-bold">Liegestütztraining</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Liegestütze erfassen: Nase tippt den Zähler, alternativ Kamera oder manuell.
                  </p>
                  <span className="mt-3 inline-block text-sm font-semibold">
                    Training starten →
                  </span>
                </Link>
                <Link
                  to="/ai"
                  className="rounded-2xl border border-border bg-card/70 p-4 transition hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="text-xs font-semibold text-primary">02 · Allgemeine KI</span>
                  <h2 className="mt-1 text-lg font-bold">Mira</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Wissen, Schreiben, Ideen, Alltag – deine vielseitige KI.
                  </p>
                  <span className="mt-3 inline-block text-sm font-semibold">Mira fragen →</span>
                </Link>
                <Link
                  to="/chat"
                  className="rounded-2xl border border-border bg-card/70 p-4 transition hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="text-xs font-semibold text-primary">03 · Gemeinsam</span>
                  <h2 className="mt-1 text-lg font-bold">Nexus Chat</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Deine Gespräche bleiben lokal auf diesem Gerät.
                  </p>
                  <span className="mt-3 inline-block text-sm font-semibold">Nexus öffnen →</span>
                </Link>
              </div>
            </details>
          </section>

          <ToolRow area="training" />
          <details className="mt-4">
            <AloDisclosureSummary
              title="Fortschritt und Widgets"
              meta={
                loading
                  ? "Wird geladen …"
                  : !workoutAvailable
                    ? "Gerade nicht verfügbar"
                    : `Liegestütze diese Woche: ${weekSessions}×`
              }
            />
            <DashboardGrid
              key={user.id}
              renderWidget={renderWidget}
              layoutScopeId={`training:${user.id}`}
            />
          </details>
        </div>
      </div>
    </main>
  );
}

function RingRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-background/40 px-3 py-2">
      <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <EmojiIcon value={icon} className="classic-only h-4 w-4" />
        <span className="sport-only">
          {label === "Bestwert" ? (
            <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : label === "Trainingsserie" ? (
            <Flame className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : (
            <Footprints className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
        </span>
        {label}
      </span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function Tile({ to, icon, label }: { to: string; icon: string; label: string }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card/50 py-3 text-[10px] font-medium text-muted-foreground"
    >
      <EmojiIcon value={icon} />
      {label}
    </Link>
  );
}

function ModeChip({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      aria-pressed={active}
      className={`counting-mode fit-mode flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium ${
        active
          ? "border-primary bg-primary/15"
          : "border-border bg-secondary/60 text-muted-foreground"
      }`}
    >
      <EmojiIcon value={icon} className="classic-only h-5 w-5" />
      <span className="sport-only" aria-hidden="true">
        {label === "Kamera" ? (
          <Camera className="h-4 w-4" />
        ) : label === "Manuell" ? (
          <Hand className="h-4 w-4" />
        ) : (
          <ScanFace className="h-4 w-4" />
        )}
      </span>
      <span className="text-center">{label}</span>
      {active && <span className="text-[10px] leading-tight">Ausgewählt</span>}
    </button>
  );
}

function PlanMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="plan-metric rounded-xl border border-border bg-card px-2 py-3">
      <div className="plan-metric-value text-lg font-semibold">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function PlanGoalNote({
  sets,
  reps,
  plannedReps,
  goal,
}: {
  sets: number;
  reps: number;
  plannedReps: number;
  goal: number;
}) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      Dieser Startplan: {sets} × {reps} = {plannedReps} Wiederholungen – ein Schritt zum Tagesziel
      von {goal}. Das Ziel gilt für den Tag, nicht für eine einzelne Einheit. Steigere nur, wenn es
      sich gut anfühlt.
    </p>
  );
}
