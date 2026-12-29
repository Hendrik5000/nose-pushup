import { EmojiIcon } from "@/components/alo/EmojiIcon";
import { ContentActions } from "@/components/alo/ContentActions";
import { DesignView } from "@/components/DesignView";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import { TrainingActionsSidebar } from "@/components/training/TrainingActionsSidebar";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AloHomeLink } from "@/components/AloHomeLink";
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
import { ShareCard } from "@/components/ShareCard";
import { SportPageIntro, SportSectionLabel } from "@/components/SportPageIntro";
import { rowsOrThrow, usePageData } from "@/lib/page-data";
import { localDateKey } from "@/lib/training-dates";
import { ArrowUpRight, Check, Clock3, Dumbbell, Flag, Play, RotateCcw } from "lucide-react";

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

type Program = {
  id: string;
  title: string;
  description: string;
  weeks: number;
  level: string;
  icon: string;
};

type ProgramDay = {
  id: string;
  program_id: string;
  day_index: number;
  focus: string;
  exercise_id: string | null;
  sets: number;
  reps: number;
  rest_s: number;
  note: string;
};

type UserProgram = {
  id: string;
  program_id: string;
  started_on: string;
  current_day: number;
  completed_at: string | null;
};

const LEVEL_LABEL: Record<string, string> = {
  beginner: "Einsteiger",
  intermediate: "Mittelstufe",
  advanced: "Fortgeschritten",
};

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
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const userId = user.id;
  const { data, failed, reload } = usePageData(userId, () => readPrograms(userId), "programs");
  const { programs, days, active, doneDays } = data ?? NO_PROGRAMS;
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [finished, setFinished] = useState<{ program: Program; days: number } | null>(null);
  const [rest, setRest] = useState<number | null>(null);

  // Pausen-Timer
  useEffect(() => {
    if (rest === null) return;
    if (rest <= 0) {
      setRest(null);
      return;
    }
    const t = setTimeout(() => setRest((r) => (r === null ? null : r - 1)), 1000);
    return () => clearTimeout(t);
  }, [rest]);

  const activeProgram = programs.find((p) => p.id === active?.program_id) ?? null;
  const programDays = useMemo(
    () => days.filter((d) => d.program_id === active?.program_id),
    [days, active],
  );
  const [previewId, setPreviewId] = useState<ProgramDay["id"] | null>(null);
  const preview = programDays.find((day) => day.id === previewId);
  const previewCard = preview && (
    <div className="fit-day" role="status">
      <strong>
        Tag {preview.day_index} · {preview.focus}
      </strong>
      <p>
        {preview.sets} × {preview.reps} · {preview.rest_s} s Pause
      </p>
      {preview.note && <p>{preview.note}</p>}
    </div>
  );
  const totalDays = programDays.length;
  const today = programDays.find((d) => d.day_index === active?.current_day) ?? null;
  const progressPct = totalDays > 0 ? Math.min(1, doneDays.length / totalDays) : 0;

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
    if (saved && last && activeProgram) setFinished({ program: activeProgram, days: totalDays });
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
    <p role="alert" className="mt-3 text-center text-sm" style={{ color: "var(--danger-text)" }}>
      {actionError}
    </p>
  );

  /** In place of the programs while they load or did not load. */
  const loadState = failed ? (
    <LoadProblem onRetry={() => void reload()} className="lg:col-start-2">
      {data
        ? "Der neueste Stand konnte nicht geladen werden."
        : "Deine Programme konnten nicht geladen werden."}
    </LoadProblem>
  ) : (
    !data && (
      <LoadWaiting shape="cards" onRetry={() => void reload()} className="lg:col-start-2">
        Programme werden geladen …
      </LoadWaiting>
    )
  );

  const finishedCard = finished && (
    <section
      aria-label="Programm abgeschlossen"
      className="mt-5 min-w-0 rounded-3xl border border-border bg-card/60 p-6 text-center lg:col-start-2"
    >
      <Flag className="mx-auto text-primary" size={28} aria-hidden="true" />
      <h2 className="mt-3 text-xl font-bold">{finished.program.title} abgeschlossen</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Du hast alle {finished.days} Tage geschafft.
      </p>
      <div className="mt-4">
        <ShareCard
          label="Zertifikat teilen"
          stats={{
            title: "Programm abgeschlossen",
            headline: finished.program.title,
            subline: `${finished.days} Tage durchgezogen`,
            rows: [
              { label: "Programm", value: finished.program.title },
              { label: "Dauer", value: `${finished.program.weeks} Wochen` },
              { label: "Tage", value: `${finished.days}` },
            ],
          }}
        />
      </div>
    </section>
  );

  return (
    <>
      <DesignView variant="sport">
        <main className="sport-only relative mx-auto grid fit-layout min-h-[100dvh] w-full max-w-6xl grid-cols-1 gap-7 px-5 py-6 sm:px-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start alo-programs-page">
          <div className="lg:col-span-2">
            <SportPageIntro
              eyebrow="TRAININGSBEREICH · 02"
              title="Trainingsprogramme"
              description="Ein klarer Plan, ein Tag nach dem anderen. Starte eine Progression oder setze dein laufendes Programm fort."
            >
              <AloHomeLink />
            </SportPageIntro>
          </div>
          <HomeAppMenuSidebar
            ariaLabel="Training"
            className="min-w-0 rounded-2xl border border-border/60 bg-card/60 p-4 lg:row-start-2 lg:sticky lg:top-6"
          >
            <TrainingActionsSidebar activePage="programs" />
          </HomeAppMenuSidebar>
          {loadState}
          {finishedCard}
          {active && activeProgram && (
            <section className="sport-focus-card min-w-0 rounded-[2rem] border border-primary/30 bg-card/70 p-6 sm:p-8 lg:col-start-2">
              <SportSectionLabel number="01">Dein aktueller Block</SportSectionLabel>
              <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
                    <span className="h-2 w-2 rounded-full bg-primary" /> Läuft gerade
                  </span>
                  <h2 className="mt-2 text-3xl font-bold tracking-tight">{activeProgram.title}</h2>
                  {userId && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-5">
                      <ContentActions
                        userId={userId}
                        title={activeProgram.title}
                        text={`${activeProgram.title}\n${activeProgram.description}\n${programDays.map((d) => `Tag ${d.day_index}: ${d.focus}, ${d.sets} × ${d.reps}, ${d.rest_s}s Pause. ${d.note}`).join("\n")}`}
                        source="Training"
                        triggerLabel="Programm speichern oder teilen"
                        iconOnly
                      />
                    </div>
                  )}
                  <p className="mt-2 text-sm text-muted-foreground">
                    Tag {active.current_day} von {totalDays} <span className="px-1">·</span>{" "}
                    {doneDays.length} erledigt
                  </p>
                </div>
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                  <Dumbbell size={26} />
                </div>
              </div>
              <div className="mt-5 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  data-fill
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPct * 100}%` }}
                />
              </div>
              {today ? (
                <div className="mt-5 rounded-3xl border border-border bg-background/40 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Heute · {today.focus}
                    </span>
                    {doneDays.includes(today.day_index) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                        <Check size={14} /> Erledigt
                      </span>
                    )}
                  </div>
                  <div className="mt-3 text-2xl font-bold">
                    {today.sets > 0
                      ? `${today.sets} × ${today.reps || "max"} ${today.exercise_id === "plank" ? "Sek." : "Wdh."}:`
                      : "Pause / Mobilität"}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{today.note}</p>
                  {today.rest_s > 0 && (
                    <button
                      onClick={() => setRest(today.rest_s)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-secondary px-4 py-3 text-sm font-semibold"
                    >
                      <Clock3 size={17} />
                      {rest !== null
                        ? `Pause läuft · ${rest}s`
                        : `Pausen-Timer starten · ${today.rest_s}s`}
                    </button>
                  )}
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {today.exercise_id ? (
                      <button
                        onClick={() =>
                          navigate({
                            to: "/workout/$exerciseId",
                            params: { exerciseId: today.exercise_id as string },
                          })
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-4 text-sm font-bold text-primary-foreground"
                      >
                        <Play size={17} /> Session starten
                      </button>
                    ) : (
                      <button
                        onClick={() => completeDay(0)}
                        disabled={busy}
                        className="rounded-2xl bg-primary px-4 py-4 text-sm font-bold text-primary-foreground disabled:opacity-50"
                      >
                        Ruhetag abhaken
                      </button>
                    )}
                    <button
                      onClick={() => completeDay(today.sets * today.reps)}
                      disabled={busy || doneDays.includes(today.day_index)}
                      className="rounded-2xl border border-border bg-secondary px-4 py-4 text-sm font-semibold disabled:opacity-50"
                    >
                      Tag erledigt
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
                    <button
                      onClick={() => void skipDay()}
                      disabled={busy}
                      className="underline underline-offset-4"
                    >
                      Tag überspringen
                    </button>
                    <button
                      onClick={() => setQuitting(true)}
                      disabled={busy}
                      className="underline underline-offset-4"
                    >
                      Programm beenden
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-3xl border border-primary/30 bg-primary/10 p-6 text-center">
                  <Flag className="mx-auto text-primary" size={30} />
                  <div className="mt-2 font-bold">Programm abgeschlossen!</div>
                </div>
              )}
              {actionProblem}
              <div data-rise className="mt-5 grid grid-cols-7 gap-2">
                {programDays.map((d) => {
                  const done = doneDays.includes(d.day_index);
                  const isToday = d.day_index === active.current_day;
                  return (
                    <button
                      type="button"
                      key={d.id}
                      data-fit-day=""
                      aria-current={isToday ? "date" : undefined}
                      aria-label={`Tag ${d.day_index}, ${d.focus}${done ? ", erledigt" : ""}`}
                      aria-pressed={previewId === d.id}
                      onClick={() => setPreviewId(previewId === d.id ? null : d.id)}
                      className={`grid h-10 place-items-center rounded-xl text-xs font-bold ${done ? "bg-primary text-primary-foreground" : isToday ? "border border-primary text-primary" : "bg-secondary text-muted-foreground"}`}
                    >
                      {d.day_index}
                    </button>
                  );
                })}
              </div>
              {previewCard}
              {doneDays.length >= totalDays && totalDays > 0 && (
                <div className="mt-5">
                  <ShareCard
                    label="Zertifikat teilen"
                    stats={{
                      title: "Programm abgeschlossen",
                      headline: activeProgram.title,
                      subline: `${totalDays} Tage durchgezogen`,
                      rows: [
                        { label: "Programm", value: activeProgram.title },
                        { label: "Dauer", value: `${activeProgram.weeks} Wochen` },
                        { label: "Tage erledigt", value: `${doneDays.length}` },
                      ],
                    }}
                  />
                </div>
              )}
            </section>
          )}
          {data && (
            <section className="min-w-0 space-y-4 lg:col-start-2">
              <SportSectionLabel number={active ? "02" : "01"}>
                {active ? "Weitere Programme" : "Programm wählen"}
              </SportSectionLabel>
              {active && (
                <p className="text-sm text-muted-foreground">
                  Beende zuerst dein laufendes Programm, um ein neues zu starten.
                </p>
              )}
              {!active && actionProblem}
              <div data-rise className="grid gap-4 sm:grid-cols-2">
                {programs
                  .filter((p) => p.id !== active?.program_id)
                  .map((p) => {
                    const count = days.filter((d) => d.program_id === p.id).length;
                    return (
                      <article
                        key={p.id}
                        className="flex min-h-56 flex-col rounded-3xl border border-border bg-card/55 p-5 sm:p-6"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                            <Dumbbell size={23} />
                          </div>
                          <ArrowUpRight size={20} className="text-muted-foreground" />
                        </div>
                        <h3 className="mt-4 text-xl font-bold">{p.title}</h3>
                        {userId && (
                          <div className="mt-1 flex flex-wrap items-center gap-x-5">
                            <ContentActions
                              userId={userId}
                              title={p.title}
                              text={`${p.title}\n${p.description}\n${days
                                .filter((d) => d.program_id === p.id)
                                .map(
                                  (d) =>
                                    `Tag ${d.day_index}: ${d.focus}, ${d.sets} × ${d.reps}, ${d.rest_s}s Pause. ${d.note}`,
                                )
                                .join("\n")}`}
                              source="Training"
                              triggerLabel="Programm speichern oder teilen"
                              iconOnly
                            />
                          </div>
                        )}
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                          {p.description}
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-muted-foreground">
                          <span className="rounded-full bg-secondary px-3 py-1.5">
                            {p.weeks} Wochen
                          </span>
                          <span className="rounded-full bg-secondary px-3 py-1.5">
                            {count} Einheiten
                          </span>
                          <span className="rounded-full bg-secondary px-3 py-1.5">
                            {LEVEL_LABEL[p.level] ?? p.level}
                          </span>
                        </div>
                        {!active && (
                          <button
                            onClick={() => startProgram(p.id)}
                            disabled={busy}
                            className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3.5 text-sm font-bold text-primary-foreground disabled:opacity-40"
                          >
                            <Play size={16} /> Programm starten
                          </button>
                        )}
                      </article>
                    );
                  })}
              </div>
              <p className="text-xs text-muted-foreground">
                Wochenzahl = hinterlegte Laufzeit; Einheiten = gespeicherte Tagespläne, nicht
                automatisch auf Wochen verteilt.
              </p>
            </section>
          )}
        </main>
      </DesignView>
      <DesignView variant="classic">
        <main className="classic-only relative mx-auto grid fit-layout min-h-[100dvh] content-start w-full max-w-6xl grid-cols-1 gap-x-5 px-5 pt-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start alo-programs-page">
          <AppPageHeader title="Programme" className="lg:col-span-2" />
          <HomeAppMenuSidebar
            ariaLabel="Training"
            className="mt-5 min-w-0 rounded-2xl border border-border/60 bg-card/60 p-4 lg:col-start-1 lg:row-start-2 lg:sticky lg:top-6"
          >
            <TrainingActionsSidebar activePage="programs" />
          </HomeAppMenuSidebar>

          {loadState}
          {finishedCard}

          {/* Aktives Programm */}
          {active && activeProgram && (
            <section className="mt-5 min-w-0 rounded-3xl border border-border bg-card/60 p-5 backdrop-blur lg:col-start-2">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs text-primary">Läuft gerade</div>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight">{activeProgram.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Tag {active.current_day} von {totalDays} · {doneDays.length} erledigt
                  </p>
                </div>
                {userId && (
                  <div className="-mr-2 flex shrink-0">
                    <ContentActions
                      userId={userId}
                      title={activeProgram.title}
                      text={`${activeProgram.title}\n${activeProgram.description}\n${programDays.map((d) => `Tag ${d.day_index}: ${d.focus}, ${d.sets} × ${d.reps}, ${d.rest_s}s Pause. ${d.note}`).join("\n")}`}
                      source="Training"
                      triggerLabel="Programm speichern oder teilen"
                      iconOnly
                    />
                  </div>
                )}
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  data-fill
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPct * 100}%` }}
                />
              </div>

              {today ? (
                <div className="mt-4 rounded-2xl border border-border bg-background/40 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Heute · {today.focus}</span>
                    {doneDays.includes(today.day_index) && (
                      <span className="text-[10px] font-semibold text-primary">erledigt</span>
                    )}
                  </div>
                  <div className="mt-2 text-lg font-semibold">
                    {today.sets > 0
                      ? `${today.sets} × ${today.reps || "max"} ${
                          today.exercise_id === "plank" ? "Sek." : "Wdh."
                        }`
                      : "Pause / Mobilität"}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{today.note}</p>

                  {today.exercise_id ? (
                    <button
                      onClick={() =>
                        navigate({
                          to: "/workout/$exerciseId",
                          params: { exerciseId: today.exercise_id as string },
                        })
                      }
                      className="mt-4 min-h-12 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition active:scale-[0.98]"
                    >
                      Session starten
                    </button>
                  ) : (
                    <button
                      onClick={() => completeDay(0)}
                      disabled={busy}
                      className="mt-4 min-h-12 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      Ruhetag abhaken
                    </button>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {today.rest_s > 0 && (
                      <button
                        onClick={() => setRest(today.rest_s)}
                        className="min-h-11 grow rounded-xl border border-border bg-secondary px-2 text-sm font-medium text-secondary-foreground"
                      >
                        {rest !== null ? `Pause… ${rest} s` : `Pause · ${today.rest_s} s`}
                      </button>
                    )}
                    <button
                      onClick={() => completeDay(today.sets * today.reps)}
                      disabled={busy || doneDays.includes(today.day_index)}
                      className="min-h-11 grow rounded-xl border border-border bg-secondary px-2 text-sm font-medium text-secondary-foreground disabled:opacity-50"
                    >
                      Tag erledigt
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground">
                    <button
                      onClick={() => void skipDay()}
                      disabled={busy}
                      className="min-h-11 underline underline-offset-4"
                    >
                      Tag überspringen
                    </button>
                    <button
                      onClick={() => setQuitting(true)}
                      disabled={busy}
                      className="min-h-11 underline underline-offset-4"
                    >
                      Programm beenden
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/10 p-4 text-center">
                  <EmojiIcon value="🏅" className="h-7 w-7" />
                  <div className="mt-1 text-sm font-semibold">Programm abgeschlossen!</div>
                </div>
              )}

              {/* Tagesübersicht */}
              {actionProblem}
              <div data-rise className="mt-4 grid grid-cols-7 gap-1.5">
                {programDays.map((d) => {
                  const done = doneDays.includes(d.day_index);
                  const isToday = d.day_index === active.current_day;
                  return (
                    <button
                      type="button"
                      key={d.id}
                      data-fit-day=""
                      aria-current={isToday ? "date" : undefined}
                      aria-label={`Tag ${d.day_index}, ${d.focus}${done ? ", erledigt" : ""}`}
                      aria-pressed={previewId === d.id}
                      onClick={() => setPreviewId(previewId === d.id ? null : d.id)}
                      className={`flex h-8 items-center justify-center rounded-lg text-[11px] font-semibold ${
                        done
                          ? "bg-primary text-primary-foreground"
                          : isToday
                            ? "border border-primary text-primary"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {d.day_index}
                    </button>
                  );
                })}
              </div>
              {previewCard}

              {doneDays.length >= totalDays && totalDays > 0 && (
                <div className="mt-4">
                  <ShareCard
                    label="Zertifikat teilen"
                    stats={{
                      title: "Programm abgeschlossen",
                      headline: activeProgram.title,
                      subline: `${totalDays} Tage durchgezogen`,
                      rows: [
                        { label: "Programm", value: activeProgram.title },
                        { label: "Dauer", value: `${activeProgram.weeks} Wochen` },
                        { label: "Tage erledigt", value: `${doneDays.length}` },
                      ],
                    }}
                  />
                </div>
              )}
            </section>
          )}

          {/* Programmauswahl */}
          {data && (
            <section className="mt-6 min-w-0 lg:col-start-2">
              <h2 className="mb-3 text-sm font-medium text-muted-foreground">
                {active ? "Andere Programme" : "Programm wählen"}
              </h2>
              {active && (
                <p className="mb-3 text-sm text-muted-foreground">
                  Beende zuerst dein laufendes Programm, um ein neues zu starten.
                </p>
              )}
              {!active && actionProblem}
              <div data-rise className="space-y-3">
                {programs
                  .filter((p) => p.id !== active?.program_id)
                  .map((p) => {
                    const count = days.filter((d) => d.program_id === p.id).length;
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-border bg-card/50 p-4 backdrop-blur"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <EmojiIcon value={p.icon} className="h-6 w-6" />
                              <span className="text-base font-semibold">{p.title}</span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                          </div>
                          {!active && (
                            <button
                              onClick={() => startProgram(p.id)}
                              disabled={busy}
                              className="min-h-11 shrink-0 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                            >
                              Starten
                            </button>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-3">
                          <span className="text-xs text-muted-foreground">
                            {p.weeks} Wochen · {count} Einheiten · {LEVEL_LABEL[p.level] ?? p.level}
                          </span>
                          {userId && (
                            <div className="-mr-2 flex shrink-0">
                              <ContentActions
                                userId={userId}
                                title={p.title}
                                text={`${p.title}\n${p.description}\n${days
                                  .filter((d) => d.program_id === p.id)
                                  .map(
                                    (d) =>
                                      `Tag ${d.day_index}: ${d.focus}, ${d.sets} × ${d.reps}. ${d.note}`,
                                  )
                                  .join("\n")}`}
                                source="Training"
                                triggerLabel="Programm speichern oder teilen"
                                iconOnly
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Wochenzahl = hinterlegte Laufzeit; Einheiten = gespeicherte Tagespläne, nicht
                automatisch auf Wochen verteilt.
              </p>
            </section>
          )}
        </main>
      </DesignView>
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
