import { useState } from "react";
import {
  setGta6StoryPercent,
  addGta6Mission,
  removeGta6Mission,
  toggleGta6Mission,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import { groupGta6MissionsByChapter } from "@/lib/gta6-checklists";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6MissionsProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6Missions({ progress, mutate }: Gta6MissionsProps) {
  const [title, setTitle] = useState("");
  const [chapter, setChapter] = useState("");
  const groups = groupGta6MissionsByChapter(progress);

  return (
    <div className="space-y-4">
      <section
        aria-label="Story-Fortschritt"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <label
          htmlFor="gta6-story"
          className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
        >
          Story-Fortschritt: {progress.storyPercent} %
        </label>
        <input
          id="gta6-story"
          aria-describedby="gta6-story-help"
          type="range"
          min={0}
          max={100}
          step={1}
          value={progress.storyPercent}
          onChange={(event) =>
            mutate((draft) => setGta6StoryPercent(draft, Number(event.target.value)))
          }
          className="mt-3 w-full accent-fuchsia-500"
        />
        <p id="gta6-story-help" className="mt-2 text-sm text-[var(--studio-muted)]">
          Du schätzt deinen Fortschritt selbst ein. Bei 50 % und 85 % zeigt Alo auf der
          Hub-Startseite weitere Erinnerungen. Diese Werte sind keine bestätigten Spielgrenzen.
        </p>
      </section>

      <section
        aria-label="Mission hinzufügen"
        className="rounded-2xl border border-border bg-card p-4"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Missions-Checkliste erweitern
        </h2>
        <p className="mt-2 text-sm text-[var(--studio-muted)]">
          Die vorgegebenen Ziele und Kapitel sind Beispiele von Alo. Du kannst sie löschen und
          eigene Einträge hinzufügen.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="gta6-mission-title">
            Mission
          </label>
          <input
            id="gta6-mission-title"
            className="min-h-11 w-full flex-1 rounded-xl border border-border bg-background px-3 text-sm"
            placeholder="Mission oder Ziel"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <label className="sr-only" htmlFor="gta6-mission-chapter">
            Kapitel
          </label>
          <input
            id="gta6-mission-chapter"
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm sm:w-44"
            placeholder="Kapitel / Abschnitt"
            value={chapter}
            onChange={(event) => setChapter(event.target.value)}
          />
          <button
            type="button"
            disabled={!title.trim()}
            onClick={() => {
              mutate((draft) => addGta6Mission(draft, title, chapter));
              setTitle("");
              setChapter("");
            }}
            className="min-h-11 rounded-xl bg-fuchsia-600 px-4 text-sm font-semibold text-white hover:bg-fuchsia-500 disabled:opacity-50"
          >
            Hinzufügen
          </button>
        </div>
      </section>

      {groups.map((group) => (
        <section
          key={group.chapter}
          aria-label={`Missionen: ${group.chapter}`}
          className="rounded-2xl border border-border bg-card p-4"
        >
          <h2 className="text-sm font-semibold">
            {group.chapter}{" "}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {group.missions.length - group.open}/{group.missions.length} erledigt
            </span>
          </h2>
          <ul className="mt-3 space-y-2">
            {group.missions.map((mission) => (
              <li key={mission.id} className="flex items-start gap-2">
                <input
                  id={`gta6-mission-${mission.id}`}
                  type="checkbox"
                  checked={mission.done}
                  onChange={() => mutate((draft) => toggleGta6Mission(draft, mission.id))}
                  className="mt-0.5 h-5 w-5 accent-fuchsia-500"
                />
                <label
                  htmlFor={`gta6-mission-${mission.id}`}
                  className={
                    "flex-1 text-sm " + (mission.done ? "text-muted-foreground line-through" : "")
                  }
                >
                  {mission.title}
                </label>
                <button
                  type="button"
                  aria-label={`Mission ${mission.title} löschen`}
                  onClick={() => mutate((draft) => removeGta6Mission(draft, mission.id))}
                  className="min-h-11 px-2 text-sm text-muted-foreground hover:text-rose-500"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
