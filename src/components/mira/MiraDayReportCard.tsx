import { useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, listAlo, subscribeAloOwner } from "@/lib/alo-store";
import { readCalendar, saveCalendarEntry, type CalendarEntry } from "@/lib/alo-calendar";
import { buildMiraDayReport, MIRA_DAY_LABELS } from "@/lib/mira-day-report";
import type { MiraDayActionCard } from "@/lib/mira-action-cards";

const categoryLabels = {
  appointment: "Termin",
  training: "Geplantes Training",
  "free-time": "Freizeit",
  task: "Aufgabenzeit",
} as const;

export function MiraDayReportCard({
  action,
  userId,
}: {
  action: MiraDayActionCard;
  userId: string;
}) {
  const currentEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [epoch] = useState(getAloOwnerEpoch);
  const [calendar, setCalendar] = useState(false);
  const [tasks, setTasks] = useState(false);
  const [report, setReport] = useState<ReturnType<typeof buildMiraDayReport> | null>(null);
  const [selected, setSelected] = useState("");
  const [time, setTime] = useState("09:00");
  const [editId, setEditId] = useState<string | undefined>();
  const [status, setStatus] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  if (getAloOwner() !== userId || currentEpoch !== epoch) return null;
  const refresh = () => {
    try {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) throw Error();
      const next = buildMiraDayReport(
        action.date,
        calendar ? readCalendar(userId, epoch) : null,
        tasks ? listAlo("task", userId) : null,
      );
      setReport(next);
      setStatus("");
    } catch {
      setReport(null);
      setStatus("Daten konnten nicht gelesen werden.");
    }
  };
  const draftTask = report?.due.concat(report.undated).find((t) => t.id === selected && !t.waiting);
  const editEntry = report?.entries.find((e) => e.id === editId);
  const openEdit = (entry: CalendarEntry) => {
    setEditId(entry.id);
    setManualTitle(entry.title);
    setTime(entry.time);
    setSelected("");
  };
  const savePlan = () => {
    if (!calendar || !report) return;
    try {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) throw Error();
      if (!manualTitle.trim() && !draftTask) throw Error();
      if (editId) {
        const previous = readCalendar(userId, epoch).find((e) => e.id === editId);
        if (!previous || !editEntry || JSON.stringify(previous) !== JSON.stringify(editEntry))
          throw Error();
      }
      // Re-read the selected task before a new time block is committed.
      if (draftTask) {
        const current = listAlo("task", userId).find((t) => t.id === draftTask.id);
        const validated = current ? buildMiraDayReport(action.date, null, [current]) : null;
        if (
          !validated ||
          !validated.due
            .concat(validated.undated)
            .some((t) => t.id === draftTask.id && t.title === draftTask.title && !t.waiting)
        )
          throw Error();
      }
      saveCalendarEntry(
        userId,
        epoch,
        {
          title: editId ? manualTitle : (draftTask?.title ?? manualTitle),
          date: action.date,
          time,
          category: editEntry?.category ?? "task",
        },
        editId,
      );
      setSelected("");
      setEditId(undefined);
      setManualTitle("");
      refresh();
      setStatus("Plan gespeichert.");
    } catch {
      setStatus("Nicht gespeichert. Bitte Auswahl, Zeit und Konto prüfen.");
    }
  };
  return (
    <section
      className="mt-3 min-w-0 space-y-3 rounded-2xl border border-border bg-card/80 p-3"
      aria-label={MIRA_DAY_LABELS[action.mode]}
    >
      <h3 className="text-sm font-semibold">
        {MIRA_DAY_LABELS[action.mode]} ·{" "}
        {new Date(action.date + "T12:00:00").toLocaleDateString("de-DE")}
      </h3>
      <p className="text-xs text-muted-foreground">
        Wähle die Daten, die Mira lokal anzeigen darf. Keine Übertragung an einen KI-Anbieter; die
        Gesprächskarte speichert keine Inhalte deiner Termine oder Aufgaben.
      </p>
      <div className="flex flex-wrap gap-3 text-xs">
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={calendar}
            onChange={(e) => {
              setCalendar(e.target.checked);
              setReport(null);
              setEditId(undefined);
              setManualTitle("");
              setSelected("");
            }}
          />
          Kalender
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={tasks}
            onChange={(e) => {
              setTasks(e.target.checked);
              setReport(null);
              setSelected("");
              setEditId(undefined);
              setManualTitle("");
            }}
          />
          Aufgaben
        </label>
      </div>
      <button
        type="button"
        disabled={!calendar && !tasks}
        className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50"
        onClick={refresh}
      >
        {report ? "Aktualisieren" : "Lokal erstellen"}
      </button>
      {report && (
        <>
          {report.calendarAvailable && (
            <div className="space-y-1">
              <h4 className="text-xs font-semibold">
                {action.mode === "evening"
                  ? "Eingetragener Tagesplan (keine Anwesenheitsbestätigung)"
                  : "Deine Termine und geplanten Zeiten"}
              </h4>
              {!report.entries.length && (
                <p className="text-xs text-muted-foreground">Keine Einträge.</p>
              )}
              <ul className="divide-y divide-border">
                {report.entries.map((entry) => (
                  <li
                    className="flex items-center justify-between gap-2 py-2 text-sm"
                    key={entry.id}
                  >
                    <span className="min-w-0 break-words">
                      {entry.time} · {entry.title}
                      <span className="block text-xs text-muted-foreground">
                        {categoryLabels[entry.category ?? "appointment"]}
                      </span>
                    </span>
                    {action.mode === "plan" && (
                      <button
                        type="button"
                        className="min-h-11 shrink-0 text-xs"
                        onClick={() => openEdit(entry)}
                      >
                        Bearbeiten
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.tasksAvailable && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold">Offen und fällig · {report.due.length}</h4>
              {!report.due.length && (
                <p className="text-xs text-muted-foreground">Keine fälligen offenen Aufgaben.</p>
              )}
              <ul className="list-disc space-y-1 pl-4 text-sm">
                {report.due.map((task) => (
                  <li className="break-words" key={task.id}>
                    {task.title}
                    {task.waiting ? " · wartet" : ""}
                    {task.due !== action.date ? " · überfällig" : ""}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {report.undated.length} weitere offene Aufgaben ohne Datum.
                {report.conflicting > 0
                  ? ` ${report.conflicting} Konflikte werden nicht eingeplant.`
                  : ""}
              </p>
              {action.mode === "evening" && (
                <>
                  <h4 className="text-xs font-semibold">
                    Nachweislich erledigt heute · {report.completed.length}
                  </h4>
                  <ul className="list-disc space-y-1 pl-4 text-sm">
                    {report.completed.map((task) => (
                      <li className="break-words" key={task.id}>
                        {task.title}
                      </li>
                    ))}
                  </ul>
                  {report.unknownCompletion > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Ältere Erledigungen ohne Abschlussdatum werden nicht als heutige Leistung
                      gezählt.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {action.mode === "plan" && calendar && (
            <div className="space-y-2 border-t border-border pt-3">
              <h4 className="text-xs font-semibold">
                {editId ? "Zeitblock bearbeiten" : "Zeitblock planen"}
              </h4>
              {!editId && report.tasksAvailable && (
                <label className="block text-xs">
                  Aufgabe auswählen
                  <select
                    className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setManualTitle("");
                    }}
                  >
                    <option value="">Eigener Zeitblock</option>
                    {report.due
                      .concat(report.undated)
                      .filter((t) => !t.waiting)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {!selected && (
                <label className="block text-xs">
                  Titel
                  <input
                    maxLength={100}
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
                  />
                </label>
              )}
              <label className="block text-xs">
                Uhrzeit
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-2 text-sm"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={savePlan}
                  className="min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground"
                >
                  Plan speichern
                </button>
                {editId && (
                  <button
                    type="button"
                    className="min-h-11 text-xs"
                    onClick={() => {
                      setEditId(undefined);
                      setManualTitle("");
                    }}
                  >
                    Abbrechen
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
      {status && (
        <p role="status" className="text-xs text-muted-foreground">
          {status}
        </p>
      )}
    </section>
  );
}
