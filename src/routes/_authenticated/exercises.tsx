import { AloHomeLink } from "@/components/AloHomeLink";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { DesignView } from "@/components/DesignView";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import { SportPageIntro } from "@/components/SportPageIntro";
import { ExerciseLibrary } from "@/components/training/ExerciseLibrary";
import { TrainingActionsSidebar } from "@/components/training/TrainingActionsSidebar";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { ExerciseMeta } from "@/lib/exercises";
import type { LoggedSet } from "@/lib/exercise-library";
import { rowsOrThrow, usePageData } from "@/lib/page-data";

export const Route = createFileRoute("/_authenticated/exercises")({
  head: () => ({
    meta: [
      { title: "Übungen — Alo" },
      {
        name: "description",
        content:
          "Alle Übungen im Überblick: Calisthenics, Push-Up, Sit-Up, Squat, Plank und Burpee.",
      },
      { property: "og:title", content: "Übungen — Alo" },
      { property: "og:description", content: "Wähle eine Übung und starte dein Workout." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExercisesPage,
});

type Profile = { personal_bests: Record<string, number> | null; best_count: number };

async function readExercises(user: { id: string }) {
  const [exercises, profile, sets] = await Promise.all([
    supabase.from("exercises").select("*").order("sort_order").then(rowsOrThrow),
    // The list is useful without the bests and the last sets, so a failure there does not take it away.
    supabase.from("profiles").select("personal_bests, best_count").eq("id", user.id).maybeSingle(),
    supabase
      .from("workouts")
      .select("exercise_id, count, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);
  const { personal_bests, best_count } = (profile.data ?? {}) as Partial<Profile>;
  const bests = { ...personal_bests };
  if (best_count && !bests.pushup) bests.pushup = best_count;
  return {
    exercises: (exercises ?? []) as ExerciseMeta[],
    bests: profile.error ? null : bests,
    sets: (sets.data ?? []) as LoggedSet[],
  };
}

function ExercisesPage() {
  const { user } = Route.useRouteContext();
  const { data, failed, reload } = usePageData(user.id, () => readExercises(user), "exercises");

  /** The exercises, or in their place: on their way, not loaded, or really none. */
  const library = data?.exercises.some((exercise) => !exercise.id.startsWith("cali_")) ? (
    <ExerciseLibrary exercises={data.exercises} bests={data.bests} sets={data.sets ?? []} />
  ) : failed ? (
    <LoadProblem onRetry={() => void reload()}>
      Die Übungen konnten nicht geladen werden.
    </LoadProblem>
  ) : !data ? (
    <LoadWaiting shape="cards" onRetry={() => void reload()}>
      Übungen werden geladen …
    </LoadWaiting>
  ) : (
    <p className="py-7 text-center text-sm text-muted-foreground">Keine Übungen verfügbar.</p>
  );
  const sidebar = (
    <HomeAppMenuSidebar
      ariaLabel="Training"
      className="min-w-0 rounded-2xl border border-border/60 bg-card/60 p-4 lg:sticky lg:top-6"
    >
      <TrainingActionsSidebar activePage="exercises" />
    </HomeAppMenuSidebar>
  );
  const page =
    "alo-tablet-training alo-exercises-page mx-auto grid fit-layout min-h-[100dvh] content-start w-full max-w-6xl grid-cols-1 gap-x-7 gap-y-4 px-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start";

  return (
    <>
      <DesignView variant="sport">
        <main className={`sport-only ${page} py-6 sm:px-8`}>
          <div className="lg:col-span-2">
            <SportPageIntro
              eyebrow="Training"
              title="Übungen"
              description="Such dir eine Bewegung aus und leg los."
            >
              <AloHomeLink />
            </SportPageIntro>
          </div>
          {sidebar}
          <div className="lg:col-start-2">{library}</div>
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className={`classic-only ${page} pt-6`}>
          <AppPageHeader title="Übungen" className="lg:col-span-2" />
          {sidebar}
          <div className="lg:col-start-2">{library}</div>
        </main>
      </DesignView>
    </>
  );
}
