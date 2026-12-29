import { BookmarkPlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { localDay } from "@/lib/alo-store";
import {
  isDue,
  MAX_SAVED_TASKS,
  readSavedTasks,
  RHYTHMS,
  writeSavedTasks,
  type Rhythm,
  type SavedTask,
} from "@/lib/mira-agent/saved";

/** Tasks that return. Nothing starts by itself: Alo only says when one is due. */
export function AgentSavedTasks({
  userId,
  draft,
  disabled,
  onUse,
}: {
  userId: string;
  draft: string;
  disabled: boolean;
  onUse: (task: string) => void;
}) {
  const [tasks, setTasks] = useState(() => readSavedTasks(userId));
  const [error, setError] = useState("");
  const day = localDay();
  const wanted = draft.trim();
  const canKeep =
    Boolean(wanted) &&
    tasks.length < MAX_SAVED_TASKS &&
    !tasks.some((entry) => entry.task === wanted);
  const keep = (next: SavedTask[]) => {
    if (writeSavedTasks(userId, next)) {
      setTasks(next);
      setError("");
    } else setError("Dieses Gerät konnte den Auftrag nicht merken.");
  };
  const change = (id: string, part: Partial<SavedTask>) =>
    keep(tasks.map((entry) => (entry.id === id ? { ...entry, ...part } : entry)));

  if (!tasks.length && !wanted) return null;
  const sorted = [...tasks].sort((a, b) => Number(isDue(b, day)) - Number(isDue(a, day)));
  return (
    <section className="mira-agent-saved" aria-labelledby="mira-agent-saved">
      <h2 id="mira-agent-saved">Gemerkte Aufträge</h2>
      {canKeep && (
        <div className="mira-agent-buttons">
          <button
            type="button"
            onClick={() =>
              keep([
                ...tasks,
                { id: crypto.randomUUID(), task: wanted, rhythm: "never", lastDay: "" },
              ])
            }
          >
            <BookmarkPlus aria-hidden="true" /> Diesen Auftrag merken
          </button>
        </div>
      )}
      <ul>
        {sorted.map((entry) => (
          <li key={entry.id}>
            <p>
              {isDue(entry, day) && <strong>Heute dran</strong>}
              {entry.task}
            </p>
            <div className="mira-agent-buttons">
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onUse(entry.task);
                  change(entry.id, { lastDay: day });
                }}
              >
                Übernehmen
              </button>
              <select
                className="mira-agent-select"
                aria-label={`Wie oft: ${entry.task}`}
                value={entry.rhythm}
                onChange={(event) => change(entry.id, { rhythm: event.target.value as Rhythm })}
              >
                {Object.entries(RHYTHMS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-icon=""
                aria-label={`Nicht mehr merken: ${entry.task}`}
                onClick={() => keep(tasks.filter(({ id }) => id !== entry.id))}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
