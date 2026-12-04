// Alo 1.273: Aufgaben-Widget — anlegen, abhaken, entfernen.
// Ehrlich: lokal auf diesem Gerät gespeichert (user-scoped), keine Cloud-
// Synchronisation und keine erfundenen Aufgaben.

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ListTodo, Plus, Trash2 } from "lucide-react";
import {
  addTask,
  loadTasks,
  removeTask,
  saveTasks,
  toggleTask,
  type DashboardTask,
} from "@/lib/tasks";

const INPUT_CLASS =
  "min-h-11 rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function DashboardTasksCard({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<DashboardTask[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [title, setTitle] = useState("");

  useEffect(() => {
    setTasks(loadTasks(window.localStorage, userId));
    setLoaded(true);
  }, [userId]);

  const open = useMemo(() => tasks.filter((task) => !task.done).length, [tasks]);

  const persist = (next: DashboardTask[]) => {
    try {
      setTasks(saveTasks(window.localStorage, userId, next));
      setError(null);
    } catch {
      setError("Aufgaben konnten nicht lokal gespeichert werden.");
    }
  };

  const submit = () => {
    const { tasks: next, task } = addTask(tasks, { title });
    if (!task) {
      setFormError(
        tasks.length >= 50
          ? "Die Liste ist voll (50 Aufgaben). Bitte erst etwas erledigen oder entfernen."
          : "Bitte einen Titel angeben.",
      );
      return;
    }
    setFormError(null);
    setTitle("");
    persist(next);
  };

  return (
    <section
      className="rounded-3xl border border-border bg-card/60 p-4"
      aria-label="Aufgaben — deine eigene To-do-Liste"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <ListTodo aria-hidden="true" className="size-4" />
          Aufgaben
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {open} offen · {tasks.length} gesamt
        </span>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!loaded && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Lade Aufgaben…
        </p>
      )}

      {loaded && tasks.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Noch keine Aufgabe. Trage unten etwas ein, das du erledigen willst — abhaken inklusive.
        </p>
      )}

      {loaded && tasks.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {tasks.map((task) => (
            <li
              key={task.id}
              className={
                task.done
                  ? "rounded-xl border border-border/50 bg-background/30 p-3"
                  : "rounded-xl border border-primary/30 bg-primary/5 p-3"
              }
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => persist(toggleTask(tasks, task.id))}
                  aria-label={`Aufgabe "${task.title}" als ${task.done ? "offen" : "erledigt"} markieren`}
                  className="size-5 shrink-0 accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={
                      task.done
                        ? "block text-sm text-muted-foreground line-through"
                        : "block text-sm font-semibold"
                    }
                  >
                    {task.title}
                  </span>
                  {task.done ? (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <CheckCircle2 aria-hidden="true" className="size-3" />
                      erledigt
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={() => persist(removeTask(tasks, task.id))}
                  aria-label={`Aufgabe "${task.title}" entfernen`}
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 rounded-xl border border-border/70 bg-background/40 p-3">
        <p className="text-xs font-semibold">Aufgabe eintragen</p>
        <label className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
          Titel
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            maxLength={80}
            className={INPUT_CLASS}
            placeholder="z. B. Mathe-Hausaufgabe, Laufplan prüfen"
            aria-label="Titel der Aufgabe"
          />
        </label>
        {formError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {formError}
          </p>
        )}
        <button
          type="button"
          onClick={submit}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Plus aria-hidden="true" className="size-4" />
          Eintragen
        </button>
      </div>

      <p className="mt-1 text-[11px] text-muted-foreground">
        Lokal auf diesem Gerät gespeichert — keine Cloud-Synchronisation.
      </p>
    </section>
  );
}
