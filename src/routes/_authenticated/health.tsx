import "@/alo-health-compact.css";
import "@/components/health/health-motion.css";
import "@/components/health/sleep-week-chart.css";
import {
  Activity,
  ArrowRight,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Moon,
  Plus,
  Watch,
} from "lucide-react";
import { DesignView } from "@/components/DesignView";
import { createFileRoute } from "@tanstack/react-router";
import { localDateKey } from "@/lib/training-dates";
import { HealthEntryInputError, mergeHealthEntryMetrics } from "@/lib/health-entry";
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { LoadProblem, LoadWaiting } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { scrollMotion } from "@/lib/alo-motion";
import { pageKeeper, recallPage } from "@/lib/page-memory";
import { AloHomeLink } from "@/components/AloHomeLink";
import { CountUp } from "@/components/alo/CountUp";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { AppSettingsGear } from "@/components/settings/AppSettingsGear";
import { AloPageSidebar, AloPageSidebarTrigger } from "@/components/alo/AloPageSidebar";
import { SmartwatchPanel } from "@/components/SmartwatchPanel";
import { lazyPart } from "@/components/alo/lazy-part";
import { SocialArea } from "@/components/social/SocialArea";
import { HealthConnectPanel } from "@/components/HealthConnectPanel";
import { WeightTrendCard } from "@/components/WeightTrendCard";
import { SleepDebtCard } from "@/components/SleepDebtCard";
import { WeeklyStepsGoal } from "@/components/WeeklyStepsGoal";
import { SportSectionLabel } from "@/components/SportPageIntro";
import { averageMeasuredHealthValue, measuredHealthValue } from "@/lib/health-glance";
import { ReadinessCard } from "@/components/ReadinessCard";
import { RecoveryCalendar } from "@/components/RecoveryCalendar";
import { WaterTracker } from "@/components/WaterTracker";
import { MoodCheckin } from "@/components/MoodCheckin";
import { HealthToday } from "@/components/health/HealthToday";
import { ToolRow } from "@/components/tools/ToolRow";
import { HealthDayRings } from "@/components/health/HealthDayRings";
import { PersonalExtrasPanel } from "@/components/health/PersonalExtrasPanel";
import { GymVisitCalendar } from "@/components/GymVisitCalendar";
import { SmartRestTimer } from "@/components/SmartRestTimer";
import { HealthToolbox } from "@/components/HealthToolbox";
import { liveStreak, STREAK_COLUMNS } from "@/lib/training-streak";
import { formatDecimal } from "@/lib/format-number";

export const Route = createFileRoute("/_authenticated/health")({
  head: () => ({
    meta: [
      { title: "Health Connect — Alo" },
      {
        name: "description",
        content:
          "Google Health Connect, Smartwatch und Gesundheitsdaten mit dem Training verbinden.",
      },
      { property: "og:title", content: "Health Connect — Alo" },
      { property: "og:description", content: "Schritte, Schlaf und Aktivität synchronisieren." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HealthPage,
});

const HealthOrigins = lazyPart(() =>
  import("@/components/social/HealthOrigins").then((part) => part.HealthOrigins),
);

type Entry = {
  day: string;
  steps: number;
  active_kcal: number;
  weight_kg: number | null;
  sleep_min: number;
  source: string;
};

type HealthSaveFeedbackState = {
  kind: "success" | "warning" | "error";
  message: string;
};

const today = () => localDateKey(new Date());

type HealthTab = "heute" | "aktivitaet" | "schlaf" | "fitness" | "quellen";

const HEALTH_SECTION_TAB: Record<string, HealthTab> = {
  "health-today": "heute",
  "health-activity": "aktivitaet",
  "health-sleep": "schlaf",
  "health-fitness": "fitness",
  "health-sources": "quellen",
  "health-entry": "heute",
};

function handleHealthTabKeys(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('a[role="tab"]'));
  const currentIndex = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
  if (currentIndex === -1) return;
  event.preventDefault();
  const next =
    event.key === "ArrowRight"
      ? (currentIndex + 1) % tabs.length
      : (currentIndex - 1 + tabs.length) % tabs.length;
  tabs[next]?.focus();
  tabs[next]?.click();
}

function HealthOverviewCards({
  stepsToday,
  kcalToday,
  avgSteps,
  avgSleep,
  streak,
  onOpen,
}: {
  stepsToday: number | null;
  kcalToday: number | null;
  avgSteps: number | null;
  avgSleep: number | null;
  streak: number;
  onOpen: (sectionId: string) => void;
}) {
  const cards = [
    {
      section: "health-today",
      label: "Heute",
      value: stepsToday !== null ? stepsToday.toLocaleString("de-DE") : "—",
      detail:
        kcalToday !== null
          ? `${kcalToday.toLocaleString("de-DE")} aktive kcal`
          : "Aktive kcal heute nicht erfasst",
    },
    {
      section: "health-activity",
      label: "Aktivität",
      value: avgSteps !== null ? Math.round(avgSteps).toLocaleString("de-DE") : "—",
      detail: "Ø Schritte · letzte 7 Tage",
    },
    {
      section: "health-sleep",
      label: "Schlaf",
      value: avgSleep !== null ? `${formatDecimal(avgSleep / 60)} h` : "—",
      detail: "Ø Schlaf · letzte 7 Tage",
    },
    {
      section: "health-fitness",
      label: "Fitness",
      value: streak > 0 ? String(streak) : "—",
      detail:
        streak > 0 ? (streak === 1 ? "Tag Serie" : "Tage Serie in Folge") : "Gerade keine Serie",
    },
    {
      section: "health-sources",
      label: "Quellen",
      value: null,
      detail: "Health Connect oder Smartwatch einrichten",
    },
  ];
  return (
    <details className="alo-health-overview alo-fold">
      <summary>Gesundheit im Überblick</summary>
      <nav className="alo-health-vitals" aria-label="Übersicht deiner Gesundheitsbereiche">
        {cards.map((card) => (
          <button
            key={card.section}
            data-vital={card.section}
            type="button"
            className="alo-health-vital-row"
            aria-label={`${card.label} öffnen`}
            onClick={() => onOpen(card.section)}
          >
            <span>
              <strong>{card.label}</strong>
              <small>{card.detail}</small>
            </span>
            <span className="alo-health-vital-value">{card.value}</span>
            <ArrowRight aria-hidden="true" size={16} />
          </button>
        ))}
      </nav>
    </details>
  );
}

function HealthCompactHeader() {
  return (
    <AppPageHeader
      title="Gesundheit"
      back={
        <>
          <AloPageSidebarTrigger />
          <AloHomeLink iconOnly />
        </>
      }
      actions={<AppSettingsGear appId="health" className="alo-page-header-button" />}
    />
  );
}

function HealthPage() {
  const { user } = Route.useRouteContext();
  const userId = user.id;
  const memorySlot = `health-entries:${userId}`;
  const [entries, setEntries] = useState(() => recallPage<Entry[]>(memorySlot) ?? []);
  const [allDays, setAllDays] = useState(false);
  const [day, setDay] = useState(today());
  const [steps, setSteps] = useState("");
  const [kcal, setKcal] = useState("");
  const [weight, setWeight] = useState("");
  const [sleepH, setSleepH] = useState("");
  const [feedback, setFeedback] = useState<HealthSaveFeedbackState | null>(null);
  const [historyLoading, setHistoryLoading] = useState(() => !recallPage(memorySlot));
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const keep = pageKeeper(memorySlot);
    setHistoryLoading(!recallPage(memorySlot));
    setHistoryError(null);
    try {
      const allEntries: Entry[] = [];
      const pageSize = 500;
      for (let start = 0; ; start += pageSize) {
        const { data, error } = await supabase
          .from("health_entries")
          .select("day, steps, active_kcal, weight_kg, sleep_min, source")
          .order("day", { ascending: false })
          .range(start, start + pageSize - 1);
        if (error) throw error;
        const page = (data ?? []) as Entry[];
        allEntries.push(...page);
        if (page.length < pageSize) break;
      }
      keep(allEntries);
      setEntries(allEntries);
    } catch {
      setHistoryError("Der Verlauf konnte nicht geladen werden.");
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  // Konto + Streak nur lesend laden (keine DB-Änderung)
  const [streak, setStreak] = useState(0);
  const [showRestTimer, setShowRestTimer] = useState(false);
  const [healthTab, setHealthTab] = useState<HealthTab>(() => {
    if (typeof window === "undefined") return "heute";
    return HEALTH_SECTION_TAB[window.location.hash.replace("#", "")] ?? "heute";
  });

  const [entryOpen, setEntryOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#health-entry",
  );

  const openHealthSection = (sectionId: string) => {
    const tab = HEALTH_SECTION_TAB[sectionId];
    if (!tab) return;
    setHealthTab(tab);
    if (sectionId === "health-entry") setEntryOpen(true);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${sectionId}`);
      window.requestAnimationFrame(() => {
        const target = document.getElementById(sectionId);
        if (sectionId === "health-entry")
          target?.querySelector("summary")?.focus({ preventScroll: true });
        target?.scrollIntoView({
          behavior: scrollMotion(),
          block: "start",
        });
      });
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const tab = HEALTH_SECTION_TAB[window.location.hash.replace("#", "")];
      if (tab) setHealthTab(tab);
      if (window.location.hash === "#health-entry") setEntryOpen(true);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data: p, error } = await supabase
          .from("profiles")
          .select(STREAK_COLUMNS)
          .eq("id", userId)
          .maybeSingle();
        if (error) throw error;
        if (active) setStreak(liveStreak(p).days);
      } catch {
        // Streak is optional; the health page remains usable without it.
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const save = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const { data: existing, error: readError } = await supabase
        .from("health_entries")
        .select("steps, active_kcal, weight_kg, sleep_min")
        .eq("user_id", userId)
        .eq("day", day)
        .maybeSingle();
      if (readError) throw readError;

      const metrics = mergeHealthEntryMetrics(existing, {
        steps,
        kcal,
        weight,
        sleepHours: sleepH,
      });
      const payload = {
        user_id: userId,
        day,
        ...metrics,
        source: "manual",
      };
      const { error } = await supabase
        .from("health_entries")
        .upsert(payload, { onConflict: "user_id,day" });
      if (error) throw error;

      let profileWeightSaved = true;
      if (weight.trim() && payload.weight_kg !== null) {
        const { error: profileError } = await supabase
          .from("profiles")
          .update({ weight_kg: payload.weight_kg })
          .eq("id", userId);
        profileWeightSaved = !profileError;
      }
      setFeedback({
        kind: profileWeightSaved ? "success" : "warning",
        message: profileWeightSaved
          ? "Gesundheitsdaten gespeichert ✓"
          : "Gesundheitsdaten gespeichert; Profilgewicht konnte nicht aktualisiert werden.",
      });
      setSteps("");
      setKcal("");
      setSleepH("");
      void load();
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof HealthEntryInputError
            ? error.message
            : "Speichern fehlgeschlagen. Verbindung prüfen und erneut versuchen.",
      });
    } finally {
      setBusy(false);
    }
  };

  const weekStart = new Date(`${today()}T12:00:00Z`);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const week = entries.filter(
    (entry) => entry.day >= weekStart.toISOString().slice(0, 10) && entry.day <= today(),
  );
  const avgSteps = averageMeasuredHealthValue(week.map((entry) => entry.steps));
  const avgSleep = averageMeasuredHealthValue(week.map((entry) => entry.sleep_min));
  /** Whether today's values are known at all: an empty list before that says nothing. */
  const todayText = historyError
    ? "Deine Werte konnten nicht geladen werden."
    : historyLoading && !entries.length
      ? "Deine Werte werden geladen …"
      : "Noch keine Werte für heute. Verbinde deine Uhr oder erfasse Schritte, Schlaf und aktive Energie.";
  const missingValueText = historyError
    ? "Nicht geladen"
    : historyLoading && !entries.length
      ? "Wird geladen"
      : "Nicht erfasst";
  const todayEntry = entries.find((e) => e.day === today());
  const glanceSteps = measuredHealthValue(todayEntry?.steps);
  const glanceKcal = measuredHealthValue(todayEntry?.active_kcal);
  const hasTodayGlanceData =
    glanceSteps !== null ||
    glanceKcal !== null ||
    measuredHealthValue(todayEntry?.sleep_min) !== null;
  const weeklySteps = averageMeasuredHealthValue(week.map((entry) => entry.steps));
  const sleepEntries = week.filter((entry) => entry.sleep_min > 0);
  const measuredSleep = sleepEntries.length
    ? sleepEntries.reduce((sum, entry) => sum + entry.sleep_min, 0) / sleepEntries.length / 60
    : null;

  const sleepNights = Object.fromEntries(
    sleepEntries.map(({ day: date, sleep_min }) => [
      date,
      { date, hours: Math.round(sleep_min / 6) / 10, quality: null },
    ]),
  );
  const sleepToday = measuredHealthValue(todayEntry?.sleep_min);
  const hours = (value: number) => `${formatDecimal(value)} h`;
  const dayRings = <HealthDayRings steps={glanceSteps} sleepMinutes={sleepToday} />;

  const entryPanel = (
    <details
      id="health-entry"
      className="alo-health-disclosure"
      open={entryOpen}
      onToggle={(event) => setEntryOpen(event.currentTarget.open)}
    >
      <summary>Werte manuell erfassen</summary>
      <div className="alo-health-disclosure-content">
        <p className="mb-3 text-sm text-muted-foreground">
          Ein gespeicherter Gewichtswert aktualisiert auch dein Profil.
        </p>
        <div className="alo-health-entry-grid">
          <Input label="Datum" type="date" value={day} onChange={setDay} />
          <Input
            label="Schritte"
            type="number"
            value={steps}
            onChange={setSteps}
            placeholder="8000"
          />
          <Input
            label="Aktive kcal"
            type="number"
            value={kcal}
            onChange={setKcal}
            placeholder="450"
          />
          <Input
            label="Schlaf (h)"
            type="number"
            value={sleepH}
            onChange={setSleepH}
            placeholder="7.5"
          />
          <Input
            label="Gewicht (kg)"
            type="number"
            value={weight}
            onChange={setWeight}
            placeholder="78"
          />
        </div>
        <HealthSaveFeedback feedback={feedback} className="mt-3 text-sm" />
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="mt-3 min-h-11 w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto"
        >
          {busy ? "Speichere…" : "Werte speichern"}
        </button>
      </div>
    </details>
  );

  const sourcePanels = (
    <div className="alo-health-source-grid">
      <details className="alo-health-disclosure">
        <summary>Google Health Connect</summary>
        <div className="alo-health-disclosure-content">
          <HealthConnectPanel />
        </div>
      </details>
      <details className="alo-health-disclosure">
        <summary>Smartwatch</summary>
        <div className="alo-health-disclosure-content">
          <SmartwatchPanel userId={userId} />
        </div>
      </details>
      <SocialArea>
        <details className="alo-health-disclosure">
          <summary>Herkunft der Werte</summary>
          <div className="alo-health-disclosure-content">
            <HealthOrigins key={userId} />
          </div>
        </details>
      </SocialArea>
    </div>
  );

  return (
    <AloPageSidebar active="health">
      <DesignView variant="classic">
        <main className="classic-only health-classic-dashboard alo-health-page alo-tablet-health alo-health-compact mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-28 sm:px-8">
          <HealthCompactHeader />
          <div className="flex min-w-0 flex-col gap-5">
            <nav
              className="health-category-nav health-classic-category-nav"
              role="tablist"
              onKeyDown={handleHealthTabKeys}
              aria-label="Gesundheitsbereiche"
            >
              <a
                href="#health-today"
                role="tab"
                id="health-tab-heute"
                aria-selected={healthTab === "heute"}
                aria-controls="health-panel-heute"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("heute");
                }}
              >
                <HeartPulse aria-hidden="true" />
                <span>Heute</span>
              </a>
              <a
                href="#health-activity"
                role="tab"
                id="health-tab-aktivitaet"
                aria-selected={healthTab === "aktivitaet"}
                aria-controls="health-panel-aktivitaet"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("aktivitaet");
                }}
              >
                <Footprints aria-hidden="true" />
                <span>Aktivität</span>
              </a>
              <a
                href="#health-sleep"
                role="tab"
                id="health-tab-schlaf"
                aria-selected={healthTab === "schlaf"}
                aria-controls="health-panel-schlaf"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("schlaf");
                }}
              >
                <Moon aria-hidden="true" />
                <span>Schlaf</span>
              </a>
              <a
                href="#health-fitness"
                role="tab"
                id="health-tab-fitness"
                aria-selected={healthTab === "fitness"}
                aria-controls="health-panel-fitness"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("fitness");
                }}
              >
                <Dumbbell aria-hidden="true" />
                <span>Fitness</span>
              </a>
              <a
                href="#health-sources"
                role="tab"
                id="health-tab-quellen"
                aria-selected={healthTab === "quellen"}
                aria-controls="health-panel-quellen"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("quellen");
                }}
              >
                <Watch aria-hidden="true" />
                <span>Quellen</span>
              </a>
            </nav>
            <HealthOverviewCards
              stepsToday={glanceSteps}
              kcalToday={glanceKcal}
              avgSteps={avgSteps.average}
              avgSleep={avgSleep.average}
              streak={streak}
              onOpen={openHealthSection}
            />
            <div
              role="tabpanel"
              id="health-panel-heute"
              aria-labelledby="health-tab-heute"
              hidden={healthTab !== "heute"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-today"
                tabIndex={-1}
                className="health-classic-hero"
                aria-labelledby="health-classic-today-title"
              >
                <div className="health-classic-hero-copy">
                  <p className="health-classic-kicker">
                    {new Date().toLocaleDateString("de-DE", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <h2 id="health-classic-today-title">
                    {hasTodayGlanceData ? "Deine Werte im Blick." : "Wie geht es dir heute?"}
                  </h2>
                  <p>
                    {hasTodayGlanceData
                      ? glanceSteps !== null
                        ? `Heute sind ${glanceSteps.toLocaleString("de-DE")} Schritte erfasst. Entdecke deine Aktivität und gib deiner Erholung Raum.`
                        : "Für heute sind Gesundheitswerte erfasst. Ergänze weitere Angaben, wenn du möchtest."
                      : todayEntry
                        ? "Für heute gibt es einen Eintrag, aber noch keine erfassten Werte für Schritte, Schlaf oder aktive Energie."
                        : todayText}
                  </p>
                  <div className="health-classic-hero-actions">
                    <a
                      href="#health-sources"
                      onClick={(event) => {
                        event.preventDefault();
                        openHealthSection("health-sources");
                      }}
                      className="health-classic-action-secondary"
                    >
                      <Watch aria-hidden="true" /> Verbinden
                    </a>
                    <a
                      href="#health-entry"
                      onClick={(event) => {
                        event.preventDefault();
                        openHealthSection("health-entry");
                      }}
                      className="health-classic-action-primary"
                    >
                      <Plus aria-hidden="true" /> Werte erfassen <ArrowRight aria-hidden="true" />
                    </a>
                  </div>
                </div>
                <div className="health-classic-day">
                  {dayRings}
                  <dl
                    className="health-classic-today-measurements"
                    aria-label="Erfasste Tageswerte"
                  >
                    {[
                      {
                        label: "Schritte",
                        value: glanceSteps !== null && <CountUp value={glanceSteps} />,
                      },
                      {
                        label: "Aktive kcal",
                        value: glanceKcal !== null && <CountUp value={glanceKcal} />,
                      },
                      {
                        label: "Schlaf",
                        value: sleepToday !== null && (
                          <CountUp value={sleepToday / 60} text={hours} />
                        ),
                      },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          <span aria-hidden={!value}>{value || "—"}</span>
                          {!value && <small>{missingValueText}</small>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>

              <HealthToday measuredSleep={sleepToday} />
              {entryPanel}
              <ToolRow area="health" />

              <section className="health-classic-history">
                <h2 className="mb-3 text-sm font-medium text-muted-foreground">Verlauf</h2>
                {historyLoading || historyError || entries.length === 0 ? (
                  <HistoryNotice
                    loading={historyLoading}
                    error={historyError}
                    onRetry={() => void load()}
                    className="rounded-2xl border border-border bg-card/40 p-4 text-sm text-muted-foreground"
                  />
                ) : (
                  <>
                    <ul data-rise className="health-classic-history-list">
                      {(allDays ? entries : entries.slice(0, 7)).map((e) => (
                        <li key={e.day} className="health-classic-history-row">
                          <strong>
                            {new Date(e.day).toLocaleDateString("de-DE")}
                            {(e.source === "health_connect" || e.source?.startsWith("watch")) && (
                              <small>
                                {e.source === "health_connect" ? "Health Connect" : "Uhr"}
                              </small>
                            )}
                          </strong>
                          <span>
                            {[
                              e.steps > 0 && `${e.steps.toLocaleString("de-DE")} Schritte`,
                              e.active_kcal > 0 && `${e.active_kcal} kcal`,
                              e.sleep_min > 0 && `${formatDecimal(e.sleep_min / 60)} h Schlaf`,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Nur Gewicht erfasst"}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {!allDays && entries.length > 7 && (
                      <button
                        type="button"
                        className="health-classic-history-more"
                        onClick={() => setAllDays(true)}
                      >
                        Alle {entries.length} Tage anzeigen
                      </button>
                    )}
                  </>
                )}
              </section>
            </div>
            <div
              role="tabpanel"
              id="health-panel-aktivitaet"
              aria-labelledby="health-tab-aktivitaet"
              hidden={healthTab !== "aktivitaet"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-activity"
                tabIndex={-1}
                className="health-classic-activity"
                aria-label="Aktivität und Wochenübersicht"
              >
                <div className="health-classic-metrics-grid">
                  <Card
                    label="Ø Schritte (7T)"
                    value={avgSteps.average === null ? "—" : <CountUp value={avgSteps.average} />}
                  />
                  <Card
                    label="Ø Schlaf (7T)"
                    value={
                      avgSleep.average === null ? (
                        "—"
                      ) : (
                        <CountUp value={avgSleep.average / 60} text={hours} />
                      )
                    }
                  />
                  <Card
                    label="Aktive kcal heute"
                    value={glanceKcal === null ? "—" : <CountUp value={glanceKcal} />}
                  />
                </div>
                <div className="health-classic-widgets-grid">
                  <div className="health-classic-widget-card">
                    <WeeklyStepsGoal todaySteps={glanceSteps} />
                  </div>
                  <div className="health-classic-widget-card">
                    <WeightTrendCard
                      points={entries
                        .filter((e) => e.weight_kg != null)
                        .map((e) => ({ day: e.day, weight_kg: e.weight_kg as number }))}
                    />
                  </div>
                </div>
              </section>
            </div>
            <div
              role="tabpanel"
              id="health-panel-schlaf"
              aria-labelledby="health-tab-schlaf"
              hidden={healthTab !== "schlaf"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <div
                id="health-sleep"
                tabIndex={-1}
                className="health-classic-widget-card health-classic-sleep-widget"
              >
                <SleepDebtCard sleepMinutes={week.map((e) => e.sleep_min)} nights={sleepNights} />
              </div>
            </div>
            <div
              role="tabpanel"
              id="health-panel-fitness"
              aria-labelledby="health-tab-fitness"
              hidden={healthTab !== "fitness"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-fitness"
                tabIndex={-1}
                className="health-classic-fitness"
                aria-labelledby="health-fitness-title"
              >
                <h2 className="health-classic-section-heading" id="health-fitness-title">
                  Fitness &amp; Erholung
                </h2>
                <p className="health-classic-section-sub">
                  Readiness, Gelenk-Belastung, Wasser, Stimmung, Gym-Besuche und Pausen-Timer –
                  gebündelt an einem Ort.
                </p>
                <div className="health-classic-widgets-grid">
                  {userId && (
                    <div className="health-classic-widget-card">
                      <ReadinessCard userId={userId} streak={streak} compact />
                    </div>
                  )}
                  {userId && (
                    <div className="health-classic-widget-card">
                      <RecoveryCalendar userId={userId} compact />
                    </div>
                  )}
                  <div className="health-classic-widget-card">
                    <WaterTracker />
                  </div>
                  <div className="health-classic-widget-card">
                    <MoodCheckin />
                  </div>
                  <div className="health-classic-widget-card">
                    <PersonalExtrasPanel />
                  </div>
                  {userId && (
                    <div className="health-classic-widget-card">
                      <GymVisitCalendar userId={userId} />
                    </div>
                  )}
                  <div className="health-classic-widget-card">
                    {showRestTimer ? (
                      <SmartRestTimer />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowRestTimer(true)}
                        className="min-h-11 w-full rounded-xl border border-border bg-secondary/50 px-3 text-xs font-semibold"
                      >
                        <Activity aria-hidden="true" className="mr-1 inline h-4 w-4" />{" "}
                        {"Smart Pausen-Timer starten"}
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section className="health-classic-toolbox" aria-labelledby="health-toolbox-title">
                <h2 className="health-classic-section-heading" id="health-toolbox-title">
                  Werkzeuge &amp; Einblicke
                </h2>
                <HealthToolbox entries={entries} />
              </section>
            </div>
            <div
              role="tabpanel"
              id="health-panel-quellen"
              aria-labelledby="health-tab-quellen"
              hidden={healthTab !== "quellen"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section id="health-sources" tabIndex={-1} className="health-classic-sources">
                <h2 className="health-classic-section-heading">Datenquellen verbinden</h2>
                {sourcePanels}
              </section>
            </div>
          </div>
        </main>
      </DesignView>
      <DesignView variant="sport">
        <main className="sport-only sport-health-page alo-health-page alo-tablet-health alo-health-compact mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col gap-6 px-5 py-6 pb-28 sm:px-8">
          <HealthCompactHeader />
          <div className="flex min-w-0 flex-col gap-5">
            <nav
              className="health-category-nav"
              role="tablist"
              onKeyDown={handleHealthTabKeys}
              aria-label="Gesundheitsbereiche"
            >
              <a
                href="#health-today"
                role="tab"
                id="health-tab-heute"
                aria-selected={healthTab === "heute"}
                aria-controls="health-panel-heute"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("heute");
                }}
              >
                <HeartPulse aria-hidden="true" />
                <span>Heute</span>
              </a>
              <a
                href="#health-activity"
                role="tab"
                id="health-tab-aktivitaet"
                aria-selected={healthTab === "aktivitaet"}
                aria-controls="health-panel-aktivitaet"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("aktivitaet");
                }}
              >
                <Footprints aria-hidden="true" />
                <span>Aktivität</span>
              </a>
              <a
                href="#health-sleep"
                role="tab"
                id="health-tab-schlaf"
                aria-selected={healthTab === "schlaf"}
                aria-controls="health-panel-schlaf"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("schlaf");
                }}
              >
                <Moon aria-hidden="true" />
                <span>Schlaf</span>
              </a>
              <a
                href="#health-fitness"
                role="tab"
                id="health-tab-fitness"
                aria-selected={healthTab === "fitness"}
                aria-controls="health-panel-fitness"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("fitness");
                }}
              >
                <Dumbbell aria-hidden="true" />
                <span>Fitness</span>
              </a>
              <a
                href="#health-sources"
                role="tab"
                id="health-tab-quellen"
                aria-selected={healthTab === "quellen"}
                aria-controls="health-panel-quellen"
                onClick={(event) => {
                  event.preventDefault();
                  setHealthTab("quellen");
                }}
              >
                <Watch aria-hidden="true" />
                <span>Quellen</span>
              </a>
            </nav>
            <HealthOverviewCards
              stepsToday={glanceSteps}
              kcalToday={glanceKcal}
              avgSteps={avgSteps.average}
              avgSleep={avgSleep.average}
              streak={streak}
              onOpen={openHealthSection}
            />
            <div
              role="tabpanel"
              id="health-panel-heute"
              aria-labelledby="health-tab-heute"
              hidden={healthTab !== "heute"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-today"
                tabIndex={-1}
                className="health-daily-hero"
                aria-labelledby="health-daily-title"
              >
                <span className="health-hero-icon" aria-hidden="true">
                  <HeartPulse aria-hidden="true" />
                </span>
                <p className="sport-kicker">Dein Tag im Blick</p>
                <h2 id="health-daily-title">
                  {hasTodayGlanceData ? "Deine Werte im Blick." : "Wie geht es dir heute?"}
                </h2>
                <p>
                  {hasTodayGlanceData
                    ? glanceSteps !== null
                      ? `Heute sind ${glanceSteps.toLocaleString("de-DE")} Schritte erfasst. Entdecke deine Aktivität und gib deiner Erholung Raum.`
                      : "Für heute sind Gesundheitswerte erfasst. Ergänze weitere Angaben, wenn du möchtest."
                    : todayEntry
                      ? "Für heute gibt es einen Eintrag, aber noch keine erfassten Werte für Schritte, Schlaf oder aktive Energie."
                      : todayText}
                </p>
                {dayRings}
                {hasTodayGlanceData && (
                  <dl className="health-today-measurements" aria-label="Erfasste Tageswerte">
                    {[
                      {
                        label: "Schritte",
                        value: glanceSteps !== null && <CountUp value={glanceSteps} />,
                      },
                      {
                        label: "Aktive kcal",
                        value: glanceKcal !== null && <CountUp value={glanceKcal} />,
                      },
                      {
                        label: "Schlaf",
                        value: sleepToday !== null && (
                          <CountUp value={sleepToday / 60} text={hours} />
                        ),
                      },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value || "—"}</dd>
                        {!value && <small>{missingValueText}</small>}
                      </div>
                    ))}
                  </dl>
                )}
                <div className="health-hero-actions">
                  <a
                    href="#health-sources"
                    onClick={(event) => {
                      event.preventDefault();
                      openHealthSection("health-sources");
                    }}
                    className="health-source-action"
                  >
                    <Watch aria-hidden="true" /> Verbinden
                  </a>
                  <a
                    href="#health-entry"
                    onClick={(event) => {
                      event.preventDefault();
                      openHealthSection("health-entry");
                    }}
                    className="health-hero-action"
                  >
                    <Plus aria-hidden="true" /> <span>Werte erfassen</span>{" "}
                    <ArrowRight aria-hidden="true" />
                  </a>
                </div>
              </section>

              <HealthToday measuredSleep={sleepToday} />
              {entryPanel}
              <ToolRow area="health" />

              <SportSectionLabel number="02">Verlauf · letzte 14 Tage</SportSectionLabel>
              {historyLoading || historyError || entries.length === 0 ? (
                <HistoryNotice
                  loading={historyLoading}
                  error={historyError}
                  onRetry={() => void load()}
                  className="rounded-2xl border border-border/70 bg-card/60 p-5 text-sm text-muted-foreground"
                />
              ) : (
                <ol
                  aria-label="Gesundheitsverlauf nach Tagen"
                  className="grid gap-3 border-l-2 border-primary/30 pl-3"
                >
                  {entries.map((e) => (
                    <li
                      key={e.day}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/60 p-4"
                    >
                      <div>
                        <div className="font-semibold">
                          <time dateTime={e.day}>
                            {new Date(e.day + "T12:00:00").toLocaleDateString("de-DE", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </time>
                          {(e.source === "health_connect" ||
                            e.source === "watch" ||
                            e.source?.startsWith("watch")) && (
                            <span className="ml-2 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">
                              {e.source === "health_connect" ? "HC" : "⌚"}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {e.steps > 0
                            ? `${e.steps.toLocaleString("de-DE")} Schritte`
                            : "Schritte nicht erfasst"}
                        </div>
                      </div>
                      <div className="text-right text-xs tabular-nums text-muted-foreground">
                        {e.active_kcal > 0 ? `${e.active_kcal} kcal` : "kcal nicht erfasst"}
                        <br />
                        {e.sleep_min > 0
                          ? `${formatDecimal(e.sleep_min / 60)} h Schlaf`
                          : "Schlaf nicht erfasst"}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div
              role="tabpanel"
              id="health-panel-aktivitaet"
              aria-labelledby="health-tab-aktivitaet"
              hidden={healthTab !== "aktivitaet"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-activity"
                tabIndex={-1}
                className="health-bento-grid grid grid-cols-2 gap-3"
              >
                <div className="health-energy-card">
                  <div className="health-card-heading">
                    <Flame aria-hidden="true" />
                    <span>Energie &amp; Schritte</span>
                  </div>
                  <div className="health-energy-values">
                    <div>
                      <strong>{glanceKcal !== null ? <CountUp value={glanceKcal} /> : "—"}</strong>
                      <span>
                        {glanceKcal !== null ? "Aktive kcal" : "Aktive kcal · nicht erfasst"}
                      </span>
                    </div>
                    <div>
                      <strong>
                        {glanceSteps !== null ? <CountUp value={glanceSteps} /> : "—"}
                      </strong>
                      <span>{glanceSteps !== null ? "Schritte" : "Schritte · nicht erfasst"}</span>
                    </div>
                  </div>
                  <p>
                    {hasTodayGlanceData
                      ? "Mindestens ein Wert heute erfasst"
                      : "Noch keine Messwerte"}
                  </p>
                </div>
                <div className="health-activity-card">
                  <div className="health-card-heading">
                    <Footprints aria-hidden="true" />
                    <span>Schritte · letzte 7 Tage</span>
                  </div>
                  {weeklySteps.average === null ? (
                    <div className="health-week-empty">
                      <p>Noch keine Schrittwerte erfasst.</p>
                      <a
                        href="#health-entry"
                        onClick={(event) => {
                          event.preventDefault();
                          openHealthSection("health-entry");
                        }}
                      >
                        Wert erfassen <ArrowRight aria-hidden="true" />
                      </a>
                    </div>
                  ) : (
                    <div className="health-week-value">
                      <strong>
                        <CountUp value={weeklySteps.average} />
                      </strong>
                      <span>Schritte pro erfasstem Tag</span>
                      <p>
                        {weeklySteps.count} {weeklySteps.count === 1 ? "Tag" : "Tage"} mit Messwert
                      </p>
                    </div>
                  )}
                </div>
              </section>
            </div>
            <div
              role="tabpanel"
              id="health-panel-schlaf"
              aria-labelledby="health-tab-schlaf"
              hidden={healthTab !== "schlaf"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section className="health-sleep-card" aria-labelledby="health-sleep-title">
                <div className="health-sleep-icon">
                  <Moon aria-hidden="true" />
                </div>
                <div>
                  <p className="health-sleep-label">Erholung</p>
                  <h2 id="health-sleep-title">Schlaf</h2>
                  <p className="health-sleep-detail">
                    {measuredSleep == null
                      ? "Noch keine Schlafdaten erfasst"
                      : `Ø ${formatDecimal(measuredSleep)} h · ${sleepEntries.length} ${sleepEntries.length === 1 ? "Nacht" : "Nächte"} erfasst`}
                  </p>
                  {measuredSleep == null && (
                    <a
                      className="health-sleep-action"
                      href="#health-entry"
                      onClick={(event) => {
                        event.preventDefault();
                        openHealthSection("health-entry");
                      }}
                    >
                      Schlaf erfassen
                    </a>
                  )}
                </div>
                {measuredSleep != null && (
                  <strong>
                    {formatDecimal(measuredSleep)}
                    <span> h</span>
                  </strong>
                )}
              </section>
              <div id="health-sleep" tabIndex={-1} className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-5">
                  <WeeklyStepsGoal todaySteps={glanceSteps} />
                  <SleepDebtCard sleepMinutes={week.map((e) => e.sleep_min)} nights={sleepNights} />
                </div>
                <WeightTrendCard
                  points={entries
                    .filter((e) => e.weight_kg != null)
                    .map((e) => ({ day: e.day, weight_kg: e.weight_kg as number }))}
                />
              </div>
            </div>
            <div
              role="tabpanel"
              id="health-panel-fitness"
              aria-labelledby="health-tab-fitness"
              hidden={healthTab !== "fitness"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <section
                id="health-fitness"
                tabIndex={-1}
                className="grid gap-4 md:grid-cols-2"
                aria-label="Fitness und Erholung gebündelt"
              >
                {userId && <ReadinessCard userId={userId} streak={streak} compact />}
                {userId && <RecoveryCalendar userId={userId} compact />}
                <WaterTracker />
                <MoodCheckin />
                <PersonalExtrasPanel />
                {userId && <GymVisitCalendar userId={userId} />}
                {showRestTimer ? (
                  <SmartRestTimer />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowRestTimer(true)}
                    className="min-h-11 rounded-2xl border border-border/70 bg-card/75 px-4 text-sm font-semibold"
                  >
                    <Activity aria-hidden="true" className="mr-1 inline h-4 w-4" />{" "}
                    {"Smart Pausen-Timer starten"}
                  </button>
                )}
              </section>
              <SportSectionLabel number="02">Werkzeuge &amp; Einblicke</SportSectionLabel>
              <section aria-label="Werkzeuge und Einblicke">
                <HealthToolbox entries={entries} />
              </section>
            </div>
            <div
              role="tabpanel"
              id="health-panel-quellen"
              aria-labelledby="health-tab-quellen"
              hidden={healthTab !== "quellen"}
              className="health-tab-panel flex min-w-0 flex-col gap-5"
            >
              <SportSectionLabel number="01">Datenquellen verbinden</SportSectionLabel>
              <div id="health-sources" tabIndex={-1}>
                {sourcePanels}
              </div>
            </div>
          </div>
        </main>
      </DesignView>
    </AloPageSidebar>
  );
}

function HealthSaveFeedback({
  feedback,
  className,
}: {
  feedback: HealthSaveFeedbackState | null;
  className: string;
}) {
  if (!feedback) return null;

  return (
    <p
      role={feedback.kind === "error" ? "alert" : "status"}
      aria-atomic="true"
      className={`${className} rounded-xl border px-3 py-2 ${
        feedback.kind === "success"
          ? "border-primary/30 bg-primary/5 text-primary"
          : feedback.kind === "warning"
            ? "border-amber-500/30 bg-amber-500/5 text-foreground"
            : "border-destructive/30 bg-destructive/5 text-destructive"
      }`}
    >
      {feedback.message}
    </p>
  );
}

function HistoryNotice({
  loading,
  error,
  onRetry,
  className,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  className: string;
}) {
  if (loading)
    return (
      <LoadWaiting className={className} onRetry={onRetry}>
        Gesundheitsdaten werden geladen …
      </LoadWaiting>
    );
  if (!error) return <p className={className}>Noch keine Gesundheitsdaten.</p>;
  return (
    <LoadProblem className={className} onRetry={onRetry}>
      {error}
    </LoadProblem>
  );
}

function Card({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card/50 px-4 py-4 backdrop-blur">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className={`block min-w-0 ${type === "date" ? "col-span-full" : ""}`}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <input
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="box-border w-full min-w-0 max-w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );
}
