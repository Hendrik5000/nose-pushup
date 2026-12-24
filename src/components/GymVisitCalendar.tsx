import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getGymVisits, setGymVisit } from "@/lib/gym-partner";
import {
  countUniqueGymDays,
  gymDayInMonth,
  gymDateJump,
  localDateFromKey,
  localDayKey,
  mondayFirstMonthGrid,
  mondayWeekRange,
  monthDayRange,
  type GymDayKey,
} from "@/apps/training/gym-calendar";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MIN_MONTH = new Date(2000, 0, 1, 12);

type CalendarData = {
  queryKey: string;
  status: "loading" | "ready" | "error";
  monthDays: GymDayKey[];
  weekDays: GymDayKey[];
  error?: string;
};

const buttonClass =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45";

export function GymVisitCalendar({
  userId,
  enabled = true,
  refreshKey,
}: {
  userId: string;
  enabled?: boolean;
  refreshKey?: string | number;
}) {
  if (!enabled || !userId) return null;
  return <GymVisitCalendarForAccount key={userId} userId={userId} refreshKey={refreshKey} />;
}

function GymVisitCalendarForAccount({
  userId,
  refreshKey,
}: {
  userId: string;
  refreshKey?: string | number;
}) {
  const enabled = true;
  const [selectedDay, setSelectedDay] = useState(() => localDayKey(new Date()));
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1, 12);
  });
  const [data, setData] = useState<CalendarData | null>(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dateJumpOpen, setDateJumpOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState("");
  const [dateError, setDateError] = useState(false);
  const dateJumpButton = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const busyRef = useRef(false);

  const monthRange = useMemo(() => monthDayRange(month), [month]);
  const weekRange = mondayWeekRange(new Date());
  const today = localDayKey(new Date());
  const queryKey = `${userId}|${monthRange.startDay}|${weekRange.startDay}|${today}`;
  const monthGrid = useMemo(() => mondayFirstMonthGrid(month), [month]);
  const atMinimumMonth = month.getFullYear() === 2000 && month.getMonth() === 0;
  const currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);
  const atCurrentMonth =
    month.getFullYear() === currentMonth.getFullYear() &&
    month.getMonth() === currentMonth.getMonth();

  useEffect(() => {
    const request = ++generation.current;
    let cancelled = false;
    if (!enabled || !userId) {
      setData(null);
      return () => {
        cancelled = true;
      };
    }

    setData({ queryKey, status: "loading", monthDays: [], weekDays: [] });
    void Promise.all([
      getGymVisits(monthRange.startDay, monthRange.endDay),
      getGymVisits(weekRange.startDay, weekRange.endDay),
    ])
      .then(([monthDays, weekDays]) => {
        if (cancelled || generation.current !== request) return;
        setData({ queryKey, status: "ready", monthDays, weekDays });
      })
      .catch((error: unknown) => {
        if (cancelled || generation.current !== request) return;
        // Clear all displayed visit data on error; backend schema errors are shown verbatim.
        setData({
          queryKey,
          status: "error",
          monthDays: [],
          weekDays: [],
          error:
            error instanceof Error
              ? error.message
              : "Gym-Besuche konnten nicht geladen werden. Bitte versuche es erneut.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    userId,
    queryKey,
    monthRange.startDay,
    monthRange.endDay,
    weekRange.startDay,
    weekRange.endDay,
    refreshKey,
    retry,
  ]);

  const ownedData = data?.queryKey === queryKey ? data : null;
  const isLoading = !ownedData || ownedData.status === "loading";
  const isError = ownedData?.status === "error";
  const monthDays = ownedData?.status === "ready" ? ownedData.monthDays : [];
  const weekDays = ownedData?.status === "ready" ? ownedData.weekDays : [];
  const monthVisitSet = new Set(
    monthDays.filter((day) => day >= monthRange.startDay && day <= monthRange.endDay),
  );
  const hasVisit = (day: GymDayKey) =>
    day >= monthRange.startDay && day <= monthRange.endDay
      ? monthVisitSet.has(day)
      : weekDays.includes(day);
  const monthCount = countUniqueGymDays(monthDays, monthRange.startDay, monthRange.endDay);
  const weekCount = countUniqueGymDays(weekDays, weekRange.startDay, weekRange.endDay);

  const changeMonth = (offset: number) => {
    if (busyRef.current) return;
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1, 12);
    const latest = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12);
    if (next < MIN_MONTH || next > latest) return;
    setMonth(next);
    setSelectedDay((day) => gymDayInMonth(day, next));
  };

  const toggleVisit = async (day: GymDayKey) => {
    if (busyRef.current || day > today || isLoading || isError || !enabled || !userId) return;
    busyRef.current = true;
    setBusy(true);
    // Remove the currently displayed owner's data while the write is in flight.
    setData({ queryKey, status: "loading", monthDays: [], weekDays: [] });
    try {
      await setGymVisit(day, !hasVisit(day));
      setRetry((value) => value + 1);
    } catch (error) {
      setData({
        queryKey,
        status: "error",
        monthDays: [],
        weekDays: [],
        error:
          error instanceof Error
            ? error.message
            : "Der Gym-Besuch konnte nicht gespeichert werden. Bitte versuche es erneut.",
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (!enabled || !userId) return null;

  const monthTitle = month.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  const selectedFuture = selectedDay > today;
  const selectedVisited = hasVisit(selectedDay);
  const selectedLabel = localDateFromKey(selectedDay)!.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const selectedKnown = !isLoading && !isError;
  const goToday = () => {
    if (busyRef.current) return;
    setMonth(currentMonth);
    setSelectedDay(today);
  };

  const jumpToDate = () => {
    if (busyRef.current) return;
    const next = gymDateJump(dateDraft, localDayKey(new Date()));
    if (!next) {
      setDateError(true);
      return;
    }
    setMonth(next);
    setSelectedDay(dateDraft);
    setDateError(false);
    setDateJumpOpen(false);
    dateJumpButton.current?.focus();
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 sm:p-5"
      aria-labelledby="gym-visit-calendar-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Dein privater Verlauf
          </p>
          <h3 id="gym-visit-calendar-title" className="mt-1 text-lg font-bold">
            Gym-Besuche
          </h3>
        </div>
        <button
          type="button"
          className={`${buttonClass} shrink-0 bg-primary/10 text-primary`}
          disabled={busy || (atCurrentMonth && selectedDay === today)}
          onClick={goToday}
        >
          Zu heute
        </button>
      </div>

      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer">So zählt ein Besuch</summary>
        <p className="mt-1">
          Ein Gym-Tag zählt einmal. Gespeicherte Gym-Sätze markieren den Tag automatisch; du kannst
          Besuche auch ohne Partner nachtragen. Das Entfernen ändert nur den Besuchsmarker, nicht
          gespeicherte Sätze oder deinen Verlauf.
        </p>
      </details>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-background/60 p-3">
          <p className="text-xs text-muted-foreground">Diese Woche</p>
          <p className="mt-1 text-xl font-bold tabular-nums" aria-live="polite">
            {isLoading ? "–" : isError ? "–" : weekCount}
            <span className="ml-1 text-sm font-medium text-muted-foreground">
              {!isLoading && !isError && weekCount === 1 ? "Tag" : "Tage"}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-border bg-background/60 p-3">
          <p className="text-xs text-muted-foreground">Im angezeigten Monat</p>
          <p className="mt-1 text-xl font-bold tabular-nums" aria-live="polite">
            {isLoading ? "–" : isError ? "–" : monthCount}
            <span className="ml-1 text-sm font-medium text-muted-foreground">
              {!isLoading && !isError && monthCount === 1 ? "Tag" : "Tage"}
            </span>
          </p>
        </div>
      </div>

      <div
        className="mt-4 flex items-center justify-between gap-2"
        role="group"
        aria-label="Monatsnavigation"
        onKeyDown={(event) => {
          if (busyRef.current || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
          event.preventDefault();
          changeMonth(event.key === "ArrowLeft" ? -1 : 1);
          event.currentTarget.querySelector("h4")?.focus({ preventScroll: true });
        }}
      >
        <button
          type="button"
          className={buttonClass}
          aria-label="Vorheriger Monat"
          disabled={atMinimumMonth || busy}
          onClick={() => changeMonth(-1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="ml-1 hidden sm:inline">Zurück</span>
        </button>
        <h4
          tabIndex={0}
          className="min-w-0 text-center text-base font-semibold capitalize outline-none focus-visible:ring-2"
          aria-live="polite"
          aria-label={`${monthTitle}; mit Pfeiltasten Monat wechseln`}
        >
          {monthTitle}
        </h4>
        <button
          type="button"
          className={buttonClass}
          aria-label="Nächster Monat"
          disabled={atCurrentMonth || busy}
          onClick={() => changeMonth(1)}
        >
          <span className="mr-1 hidden sm:inline">Weiter</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2">
        <button
          ref={dateJumpButton}
          type="button"
          className="min-h-11 rounded-xl px-2 text-sm text-muted-foreground hover:text-foreground"
          aria-expanded={dateJumpOpen}
          disabled={busy}
          onClick={() => {
            if (busyRef.current) return;
            if (!dateJumpOpen) {
              setDateDraft(selectedDay);
              setDateError(false);
            }
            setDateJumpOpen(!dateJumpOpen);
          }}
        >
          Datum öffnen
        </button>
        {dateJumpOpen && (
          <form
            className="flex flex-wrap items-end gap-2 rounded-xl bg-background/60 p-3"
            onSubmit={(event) => {
              event.preventDefault();
              jumpToDate();
            }}
            noValidate
          >
            <label className="min-w-0 flex-1 text-xs text-muted-foreground">
              Datum
              <input
                type="date"
                className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-2 text-sm text-foreground"
                value={dateDraft}
                min="2000-01-01"
                max={monthDayRange(currentMonth).endDay}
                onChange={(event) => {
                  setDateDraft(event.target.value);
                  setDateError(false);
                }}
                disabled={busy}
                aria-invalid={dateError}
              />
            </label>
            <button type="submit" className={buttonClass} disabled={busy}>
              Öffnen
            </button>
            {dateError && (
              <p role="alert" className="w-full text-xs text-destructive">
                Bitte ein gültiges Datum ab Januar 2000 bis zum aktuellen Monat eingeben.
              </p>
            )}
          </form>
        )}
      </div>

      <div
        className="mt-3 grid grid-cols-7 gap-1"
        role="group"
        aria-label={`Gym-Besuche im ${monthTitle}`}
      >
        {WEEKDAYS.map((weekday) => (
          <div
            key={weekday}
            aria-hidden="true"
            className="py-1 text-center text-xs font-medium text-muted-foreground"
          >
            {weekday}
          </div>
        ))}
        {monthGrid
          .slice(0, Math.ceil((monthGrid.lastIndexOf(monthRange.endDay) + 1) / 7) * 7)
          .map((day, index) => {
            if (!day)
              return <div key={`empty-${index}`} aria-hidden="true" className="aspect-square" />;
            const visited = monthVisitSet.has(day);
            const future = day > today;
            const selected = day === selectedDay;
            const date = localDateFromKey(day)!;
            const spokenDate = date.toLocaleDateString("de-DE", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            });
            return (
              <div key={day} className="min-w-0">
                <button
                  type="button"
                  aria-label={`${spokenDate}${day === today ? " · Heute" : ""} · ${future ? "zukünftig" : !selectedKnown ? "Status unbekannt" : visited ? "besucht" : "nicht besucht"}`}
                  aria-pressed={selected}
                  aria-current={day === today ? "date" : undefined}
                  disabled={busy}
                  onClick={() => setSelectedDay(day)}
                  className={`relative flex aspect-square w-full flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    selected
                      ? "border-primary bg-primary/10 font-semibold"
                      : future
                        ? "border-transparent bg-muted/30 text-muted-foreground"
                        : "border-border bg-background text-foreground hover:bg-accent"
                  }`}
                >
                  <span>{date.getDate()}</span>
                  {day === today ? <span className="text-[8px] leading-none">Heute</span> : null}
                  {selectedKnown && visited ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-0.5 top-0.5 text-[9px] leading-none"
                    >
                      ✓
                    </span>
                  ) : null}
                </button>
              </div>
            );
          })}
      </div>

      <div
        className="mt-3 rounded-xl bg-background/60 p-3"
        role="region"
        aria-label="Ausgewählter Besuchstag"
      >
        <p className="text-xs text-muted-foreground">Ausgewählter Tag</p>
        <p className="mt-1 break-words text-sm font-semibold">{selectedLabel}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {selectedFuture
            ? "Zukünftiges Datum – noch nicht eintragbar."
            : !selectedKnown
              ? "Besuchsstatus nicht bestätigt."
              : selectedVisited
                ? "Besuch eingetragen."
                : "Kein Besuch eingetragen."}
        </p>
        <button
          type="button"
          className={`${buttonClass} mt-2 w-full`}
          disabled={busy || !selectedKnown || selectedFuture}
          onClick={() => void toggleVisit(selectedDay)}
        >
          {selectedFuture
            ? "Noch nicht eintragbar"
            : !selectedKnown
              ? "Status abwarten"
              : selectedVisited
                ? "Besuch entfernen"
                : "Besuch eintragen"}
        </button>
      </div>

      {isError ? (
        <div role="alert" className="mt-3 rounded-xl border border-destructive/40 p-3 text-sm">
          <p>{ownedData?.error ?? "Gym-Besuche konnten nicht geladen werden."}</p>
          <button
            type="button"
            className="mt-2 min-h-11 font-semibold text-primary"
            onClick={() => setRetry((value) => value + 1)}
          >
            Erneut versuchen
          </button>
        </div>
      ) : isLoading ? (
        <p className="mt-3 text-center text-sm text-muted-foreground" role="status">
          Lade Gym-Kalender …
        </p>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Wähle einen Tag. Erst der Knopf darunter ändert deinen privaten Besuchsmarker.
        </p>
      )}
    </section>
  );
}
