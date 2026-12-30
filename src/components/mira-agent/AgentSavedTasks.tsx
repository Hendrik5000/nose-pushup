import { BookmarkPlus, CornerUpLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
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
  onUse,
  onClose,
}: {
  userId: string;
  draft: string;
  onUse: (task: string) => void;
  onClose: () => void;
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

  const sorted = [...tasks].sort((a, b) => Number(isDue(b, day)) - Number(isDue(a, day)));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="work-page work-dialog mira-agent-saved">
        <DialogTitle>Gemerkte Aufträge</DialogTitle>
        <DialogDescription>
          {tasks.length
            ? "Nichts startet von selbst. Alo sagt dir nur, wann einer wieder dran ist."
            : "Schreib einen Auftrag ins Feld und merke ihn dir hier, wenn du ihn öfter brauchst."}
        </DialogDescription>
        {canKeep && (
          <div className="work-buttons">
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
            <p>{wanted}</p>
          </div>
        )}
        <ul>
          {sorted.map((entry) => (
            <li key={entry.id} data-due={isDue(entry, day) || undefined}>
              <p>
                {isDue(entry, day) && <strong>Heute dran</strong>}
                {entry.task}
              </p>
              <div className="work-buttons">
                <button
                  type="button"
                  onClick={() => {
                    onUse(entry.task);
                    change(entry.id, { lastDay: day });
                    onClose();
                  }}
                >
                  <CornerUpLeft aria-hidden="true" /> Übernehmen
                </button>
                <select
                  className="work-select"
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
      </DialogContent>
    </Dialog>
  );
}
