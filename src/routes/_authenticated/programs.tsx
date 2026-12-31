import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProgramCards } from "@/components/programs/ProgramCards";
import { ProgramRun } from "@/components/programs/ProgramRun";
import { ShareCard } from "@/components/ShareCard";
import { celebrate } from "@/lib/alo-alive";
import { feedbackSuccess } from "@/lib/feedback";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { pageKeeper } from "@/lib/page-memory";
import type { Program, ProgramDay, UserProgram } from "@/lib/programs";
import { localDateKey } from "@/lib/training-dates";
import { Trophy } from "lucide-react";

export const Route = createFileRoute("/_authenticated/programs")({
  head: () => ({
    meta: [
      { title: "Trainingsprogramme — Alo" },
      {
        name: "description",
        content:
          "Mehrwöchige Push-Up- und Core-Programme mit Tagesplan, Sätzen, Pausen-Timer und Abschluss-Zertifikat.",
      },
      { property: "og:title", content: "Trainingsprogramme — Alo" },
      {
        property: "og:description",
        content: "Folge einem Programm: Tagesplan, Sätze, Pausen-Timer, Zertifikat.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProgramsPage,
});

type ProgramsData = {
  programs: Program[];
  days: ProgramDay[];
  active: UserProgram | null;
  doneDays: number[];
};

async function readPrograms(userId: string): Promise<ProgramsData> {
  const [programs, days, activeRow] = await Promise.all([
    supabase.from("programs").select("*").order("sort_order").then(rowsOrThrow),
    supabase.from("program_days").select("*").order("day_index").then(rowsOrThrow),
    supabase
      .from("user_programs")
      .select("id, program_id, started_on, current_day, completed_at")
      .eq("user_id", userId)
      .is("completed_at", null)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(rowsOrThrow),
  ]);
  const active = activeRow as UserProgram | null;
  const done = active
    ? await supabase
        .from("user_program_days")
        .select("day_index")
        .eq("user_program_id", active.id)
        .then(rowsOrThrow)
    : [];
  return {
    programs: (programs ?? []) as Program[],
    days: (days ?? []) as ProgramDay[],
    active,
    doneDays: (done ?? []).map((d) => d.day_index as number),
  };
}

const NO_PROGRAMS: ProgramsData = { programs: [], days: [], active: null, doneDays: [] };

function ProgramsPage() {
  const { user } = Route.useRouteContext();
  const userId = user.id;
  const { data, failed, reload } = usePageData(userId, () => readPrograms(userId), "programs");
  const { programs, days, active, doneDays } = data ?? NO_PROGRAMS;
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [finished, setFinished] = useState<{ program: Program; days: number } | null>(null);

  const activeProgram = programs.find((p) => p.id === active?.program_id) ?? null;
  const programDays = useMemo(
    () => days.filter((d) => d.program_id === active?.program_id),
    [days, active],
  );
  const totalDays = programDays.length;
  const today = programDays.find((d) => d.day_index === active?.current_day) ?? null;

  /** Runs one change and shows the new state, or says that nothing was saved. */
  const change = async (work: () => Promise<void>, problem: string) => {
    if (busy) return false;
    setBusy(true);
    setActionError(null);
    let saved = true;
    try {
      await work();
      await reload();
    } catch {
      saved = false;
      setActionError(problem);
    }
    setBusy(false);
    return saved;
  };

  const startProgram = (programId: string) =>
    change(async () => {
      const clearSets = pageKeeper(`program-sets:${userId}`);
      setFinished(null);
      const row = rowsOrThrow(
        await supabase
          .from("user_programs")
          .upsert(
            {
              user_id: userId,
              program_id: programId,
              started_on: localDateKey(new Date()),
              current_day: 1,
              completed_at: null,
            },
            { onConflict: "user_id,program_id" },
          )
          .select("id")
          .single(),
      );
      // A second round starts empty. Ticks from the first one would block every day.
      rowsOrThrow(
        await supabase
          .from("user_program_days")
          .delete()
          .eq("user_program_id", row?.id ?? ""),
      );
      // A new run starts without the in-memory set ticks from its previous round.
      clearSets(null);
    }, "Das Programm konnte nicht gestartet werden. Prüfe deine Verbindung und versuche es erneut.");

  const completeDay = async (repsDone: number) => {
    if (!active || !today) return;
    const nextDay = today.day_index + 1;
    const last = nextDay > totalDays;
    const saved = await change(async () => {
      const { error } = await supabase.from("user_program_days").insert({
        user_id: userId,
        user_program_id: active.id,
        day_index: today.day_index,
        reps_done: repsDone,
      });
      // Already ticked in an attempt that only got halfway: carry on from there.
      if (error && error.code !== "23505") throw error;
      rowsOrThrow(
        await supabase
          .from("user_programs")
          .update({
            current_day: last ? totalDays : nextDay,
            completed_at: last ? new Date().toISOString() : null,
          })
          .eq("id", active.id),
      );
    }, "Der Tag konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut.");
    if (!saved) return;
    feedbackSuccess();
    celebrate();
    if (last && activeProgram) setFinished({ program: activeProgram, days: totalDays });
  };

  const skipDay = async () => {
    if (!active || !today) return;
    await change(async () => {
      rowsOrThrow(
        await supabase
          .from("user_programs")
          .update({ current_day: Math.min(totalDays, today.day_index + 1) })
          .eq("id", active.id),
      );
    }, "Der Tag konnte nicht übersprungen werden. Prüfe deine Verbindung und versuche es erneut.");
  };

  const quitProgram = async () => {
    setQuitting(false);
    if (!active) return;
    await change(async () => {
      rowsOrThrow(await supabase.from("user_programs").delete().eq("id", active.id));
    }, "Das Programm konnte nicht beendet werden. Prüfe deine Verbindung und versuche es erneut.");
  };

  const actionProblem = actionError && (
    <p role="alert" className="program-problem">
      {actionError}
    </p>
  );
  const certificate = (program: Program, count: number) => (
    <ShareCard
      label="Zertifikat teilen"
      stats={{
        title: "Programm abgeschlossen",
        headline: program.title,
        subline: `${count} Tage durchgezogen`,
        rows: [
          { label: "Programm", value: program.title },
          { label: "Dauer", value: `${program.weeks} Wochen` },
          { label: "Tage", value: `${count}` },
        ],
      }}
    />
  );

  /** In place of the programs while they load or did not load. */
  const loadState = failed ? (
    <LoadProblem onRetry={() => void reload()}>
      {data
        ? "Der neueste Stand konnte nicht geladen werden."
        : "Deine Programme konnten nicht geladen werden."}
    </LoadProblem>
  ) : (
    !data && (
      <LoadWaiting shape="cards" onRetry={() => void reload()}>
        Programme werden geladen …
      </LoadWaiting>
    )
  );

  const others = programs.filter(({ id }) => id !== active?.program_id);
  /** The same frame and content in every design style. */
  const content = (
    <>
      {loadState}
      {finished && (
        <section aria-label="Programm abgeschlossen" className="program-finished">
          <Trophy aria-hidden="true" />
          <h2>{finished.program.title} abgeschlossen</h2>
          <p>Du hast alle {finished.days} Tage geschafft.</p>
          {certificate(finished.program, finished.days)}
        </section>
      )}
      {active && activeProgram && (
        <ProgramRun
          userId={userId}
          program={activeProgram}
          days={programDays}
          current={active.current_day}
          doneDays={doneDays}
          busy={busy}
          problem={actionProblem}
          certificate={certificate(activeProgram, totalDays)}
          onDone={(reps) => void completeDay(reps)}
          onSkip={() => void skipDay()}
          onQuit={() => setQuitting(true)}
        />
      )}
      {data && !failed && programs.length === 0 && (
        <p className="py-7 text-center text-sm text-muted-foreground">
          Keine Trainingsprogramme verfügbar.
        </p>
      )}
      {data && others.length > 0 && (
        <section className="program-choice">
          <h2>{active ? "Andere Programme" : "Programm wählen"}</h2>
          {active && <p>Beende zuerst dein laufendes Programm, um ein neues zu starten.</p>}
          {!active && actionProblem}
          <ProgramCards
            userId={userId}
            programs={others}
            days={days}
            running={!!active}
            busy={busy}
            onStart={(id) => void startProgram(id)}
          />
        </section>
      )}
    </>
  );

  return (
    <>
      <main className="alo-programs-page relative mx-auto min-h-[100dvh] w-full max-w-6xl px-5 pt-3 sm:px-8">
        <AppPageHeader title="Programme" />
        <div className="programs-content grid min-w-0 content-start items-start gap-5">
          {content}
        </div>
      </main>
      <AlertDialog open={quitting} onOpenChange={setQuitting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Programm beenden?</AlertDialogTitle>
            <AlertDialogDescription>
              Dein Fortschritt in „{activeProgram?.title}“ wird gelöscht
              {doneDays.length > 0 &&
                ` (${doneDays.length} ${doneDays.length === 1 ? "erledigter Tag" : "erledigte Tage"})`}
              . Deine gespeicherten Trainings bleiben erhalten.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Weitermachen</AlertDialogCancel>
            <AlertDialogAction onClick={() => void quitProgram()}>Beenden</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
