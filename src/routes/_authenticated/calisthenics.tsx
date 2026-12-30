import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { DesignView } from "@/components/DesignView";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { wholeWords } from "@/lib/whole-words";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { AloHomeLink } from "@/components/AloHomeLink";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { CaliPaths, CaliSkillTree } from "@/components/calisthenics/CaliSkillTree";
import { ExerciseFigure } from "@/components/training/ExerciseFigure";
import { CaliCheckin } from "@/components/CaliCheckin";
import { CaliLoadManager } from "@/components/CaliLoadManager";
import {
  CALI_PATHS,
  getFatigueAdvice,
  getFatigueLevel,
  getSkillStatus,
  analyzeSkillTrends,
  getDailyFocus,
  getTodayKey,
  loadCheckin,
  loadRecentCheckins,
  type CheckinData,
  type SkillTrend,
} from "@/lib/calisthenics";
import { getPlateauAdvice } from "@/lib/cali-coach.functions";
import { SportPageIntro } from "@/components/SportPageIntro";
import { ArrowRight, Leaf, TrendingDown } from "lucide-react";
import "@/components/calisthenics/calisthenics.css";

export const Route = createFileRoute("/_authenticated/calisthenics")({
  /** `path` opens the page at one of the three paths, for links from elsewhere. */
  validateSearch: ({ path }: Record<string, unknown>): { path?: string } =>
    CALI_PATHS.some(({ id }) => id === path) ? { path: path as string } : {},
  head: () => ({
    meta: [
      { title: "Calisthenics — Alo" },
      {
        name: "description",
        content:
          "Körpergewicht: Planche, Front Lever und Handstand — strukturiertes Progression-Training mit smarter Belastungssteuerung.",
      },
    ],
  }),
  component: CalisthenicsPage,
});

type WorkoutRow = {
  exercise_id: string;
  count: number;
  created_at: string;
};

type Training = {
  bests: Record<string, number>;
  /** The last 28 days, oldest first. */
  workouts: WorkoutRow[];
  trends: SkillTrend[];
};

const NO_TRAINING: Training = { bests: {}, workouts: [], trends: [] };

async function readCalisthenics(userId: string): Promise<Training> {
  const [profile, newestFirst] = await Promise.all([
    supabase
      .from("profiles")
      .select("personal_bests")
      .eq("id", userId)
      .maybeSingle()
      .then(rowsOrThrow),
    supabase
      .from("workouts")
      .select("exercise_id, count, created_at")
      .eq("user_id", userId)
      .gte("created_at", new Date(Date.now() - 28 * 86400000).toISOString())
      .order("created_at", { ascending: false })
      .then(rowsOrThrow),
  ]);
  const workouts = ((newestFirst ?? []) as WorkoutRow[]).slice().reverse();
  return {
    bests: (profile?.personal_bests ?? {}) as Record<string, number>,
    workouts,
    trends: analyzeSkillTrends(workouts),
  };
}

function CalisthenicsPage() {
  const { user } = Route.useRouteContext();
  const { data, failed, reload } = usePageData(
    user.id,
    () => readCalisthenics(user.id),
    "calisthenics",
  );
  const { bests, workouts, trends } = data ?? NO_TRAINING;
  const { path: asked } = Route.useSearch();
  const [activeTab, setActiveTab] = useState(() =>
    Math.max(
      0,
      CALI_PATHS.findIndex(({ id }) => id === asked),
    ),
  );
  // Today's check-in lives on this device
  const [checkin, setCheckin] = useState<CheckinData | null>(() => loadCheckin(getTodayKey()));

  // ─── Fatigue calculation ──────────────────────────────────────────────────
  // Count cali workouts in last 7 days
  const allCaliIds = new Set(CALI_PATHS.flatMap((p) => p.skills.map((s) => s.id)));
  const sevenDaysAgo = Date.now() - 7 * 86400000;
  const caliWorkoutsLast7 = workouts.filter(
    (w) => allCaliIds.has(w.exercise_id) && Date.parse(w.created_at) >= sevenDaysAgo,
  ).length;

  const recentCheckins = loadRecentCheckins(7);
  const avgSoreness =
    recentCheckins.length > 0
      ? recentCheckins.reduce((s, c) => s + c.soreness, 0) / recentCheckins.length
      : null;

  // ─── Stagnation (kein Training seit 14 Tagen) + Plateau (keine Verbesserung) ─
  const fourteenDaysAgo = Date.now() - 14 * 86400000;
  const recentIds = new Set(
    workouts
      .filter((w) => Date.parse(w.created_at) >= fourteenDaysAgo && allCaliIds.has(w.exercise_id))
      .map((w) => w.exercise_id),
  );
  const stagnating = CALI_PATHS.flatMap((p) =>
    p.skills.filter((s) => {
      const best = bests[s.id] ?? 0;
      return best > 0 && best < s.mastery_threshold && !recentIds.has(s.id);
    }),
  );
  const load = getFatigueAdvice(getFatigueLevel(caliWorkoutsLast7, avgSoreness));
  const plateaus = trends.filter((t) => t.plateau);
  const dailyFocus = getDailyFocus(bests, checkin);
  const skills = CALI_PATHS.flatMap((path) => path.skills);
  const masteredTotal = skills.filter(
    (skill) => (bests[skill.id] ?? 0) >= skill.mastery_threshold,
  ).length;

  /** In place of the training: every status below depends on it, so nothing is guessed. */
  const loadState = failed ? (
    <LoadProblem onRetry={() => void reload()}>
      Dein Trainingsstand konnte nicht geladen werden.
    </LoadProblem>
  ) : (
    <LoadWaiting shape="cards" onRetry={() => void reload()}>
      Training wird geladen …
    </LoadWaiting>
  );

  const focusPath = CALI_PATHS.find(({ skills }) =>
    skills.some(({ id }) => id === dailyFocus.skill?.id),
  );
  const path = CALI_PATHS[activeTab];
  /** The same content in every design style; only the heading above it differs. */
  const content = !data ? (
    loadState
  ) : (
    <div className="cali-board">
      <div className="cali-today">
        <section className="cali-focus" data-cali={focusPath?.id} data-figure-card>
          <div className="cali-stage">
            {focusPath ? <ExerciseFigure id={focusPath.id} /> : <Leaf aria-hidden="true" />}
          </div>
          <div>
            <h2>{dailyFocus.title}</h2>
            <p>{wholeWords(dailyFocus.message)}</p>
          </div>
          {dailyFocus.skill && (
            <Link to="/cali-workout/$skillId" params={{ skillId: dailyFocus.skill.id }}>
              {wholeWords(dailyFocus.skill.name)} trainieren <ArrowRight aria-hidden="true" />
            </Link>
          )}
        </section>

        {/* Check-in and load: one line until it is needed */}
        <details className="alo-fold" open={load.level === "red" || load.level === "yellow"}>
          <summary>
            <span>
              Check-in & Belastung
              <small className="block text-xs font-normal text-muted-foreground">
                {checkin ? load.title : "Heute noch nicht eingecheckt"}
              </small>
            </span>
          </summary>
          <div className="space-y-3">
            <CaliCheckin existing={checkin} onSave={(d) => setCheckin(d)} />
            <CaliLoadManager workoutsLast7Days={caliWorkoutsLast7} avgSoreness={avgSoreness} />
          </div>
        </details>

        {checkin && checkin.energy <= 2 && (
          <section className="cali-note">
            <Leaf aria-hidden="true" />
            <div>
              <h3>Heute reicht wenig</h3>
              <p>Such dir eine Kleinigkeit aus:</p>
              <ul>
                {REST_DAY_IDEAS.map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {plateaus.map((t) => (
          <PlateauCard key={t.skill.id} trend={t} />
        ))}

        {stagnating.length > 0 && (
          <section className="cali-note">
            <TrendingDown aria-hidden="true" />
            <div>
              <h3>Länger nicht trainiert</h3>
              <p>
                {stagnating.map((s) => wholeWords(s.name)).join(", ")}: seit über zwei Wochen keine
                Einheit. Steig mit weniger Wiederholungen wieder ein und halte dafür länger.
              </p>
            </div>
          </section>
        )}
      </div>

      <div className="cali-way">
        <CaliPaths active={activeTab} bests={bests} onSelect={setActiveTab} />
        <CaliSkillTree key={path.id} path={path} bests={bests} />
      </div>
    </div>
  );

  return (
    <>
      <DesignView variant="sport">
        <main className="sport-only alo-calisthenics-page mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col gap-6 px-5 py-6 sm:px-8">
          <SportPageIntro
            eyebrow="KÖRPERGEWICHT · CALISTHENICS"
            title="Baue echte Kontrolle auf"
            description="Planche, Front Lever und Handstand — trainiere mit täglichem Check-in und intelligenter Belastungssteuerung."
          >
            <AloHomeLink />
          </SportPageIntro>
          {content}
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="classic-only alo-calisthenics-page mx-auto flex min-h-[100dvh] w-full max-w-md flex-col gap-5 px-5 pt-6">
          <AppPageHeader
            title="Calisthenics"
            subtitle={data ? `${masteredTotal} von ${skills.length} Skills gemeistert` : undefined}
          />
          {content}
        </main>
      </DesignView>
    </>
  );
}

const REST_DAY_IDEAS = [
  "10 Min. Schulter-Mobilität (Circles, Wall Slides)",
  "5 Min. Handgelenke aufwärmen",
  "5 Min. Technik im Kopf durchgehen",
  "Leichtes Dehnen: Hüfte und Brust",
];

/** Plateau-Karte: Verlauf der letzten 4 Wochen + KI-Handlungsempfehlung. */
function PlateauCard({ trend }: { trend: SkillTrend }) {
  const loadAdvice = useServerFn(getPlateauAdvice);
  const [advice, setAdvice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const max = Math.max(1, ...trend.series.map((p) => p.value));
  const unitLabel = trend.skill.unit === "seconds" ? "s" : "";

  const fetchAdvice = async () => {
    setBusy(true);
    try {
      const res = await loadAdvice({
        data: {
          skillId: trend.skill.id,
          skillName: trend.skill.name,
          recentBest: trend.recentBest,
          previousBest: trend.previousBest,
          unit: trend.skill.unit,
        },
      });
      setAdvice(res.advice);
    } catch {
      setAdvice("Der Coach ist gerade nicht erreichbar — versuche es später erneut.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-studio-detail="plateau"
      className="rounded-2xl border border-orange-500/30 bg-orange-500/8 p-4"
    >
      <div className="flex items-start gap-3">
        <EmojiIcon value="📉" className="h-5 w-5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-orange-400">Plateau: {trend.skill.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Seit 2 Wochen keine Verbesserung ({trend.previousBest}
            {unitLabel} → {trend.recentBest}
            {unitLabel}).
          </p>

          {/* Mini-Verlauf */}
          <div className="mt-3 flex h-10 items-end gap-0.5">
            {trend.series.map((p) => (
              <div
                data-grow
                key={p.day}
                title={`${p.day}: ${p.value}${unitLabel}`}
                className="flex-1 rounded-sm bg-orange-400/60"
                style={{ height: `${Math.max(12, (p.value / max) * 100)}%` }}
              />
            ))}
          </div>

          {advice ? (
            <p className="mt-3 rounded-xl bg-background/50 p-3 text-xs leading-relaxed text-foreground">
              {advice}
            </p>
          ) : (
            <button
              type="button"
              onClick={fetchAdvice}
              disabled={busy}
              className="mt-3 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3 py-2 text-xs font-semibold text-orange-300 transition active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? "Coach denkt nach…" : "Coach-Tipp holen"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
