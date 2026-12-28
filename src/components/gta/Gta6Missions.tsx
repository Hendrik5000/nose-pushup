import { useId, useState } from "react";
import { EyeOff, Minus, Plus, TriangleAlert, X } from "lucide-react";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { groupGta6MissionsByChapter } from "@/lib/gta6-checklists";
import {
  currentGta6Chapter,
  gta6StoryDone,
  isGta6MissionVisible,
  nextGta6Mission,
  setGta6Spoilers,
  setGta6StoryPosition,
  toggleGta6StoryMission,
  whoLabel,
} from "@/lib/gta6-guide";
import {
  addGta6Mission,
  removeGta6Mission,
  toggleGta6Mission,
  type Gta6Progress,
} from "@/lib/gta6-progress";
import {
  GTA6_CHAPTERS,
  GTA6_MISSABLES,
  GTA6_NO_RETURN,
  GTA6_STORY,
  GTA6_STORY_TOTAL,
  gta6ChapterMissions,
  type Gta6Chapter,
} from "@/lib/gta6-story";
import { ChapterBar, CheckRow, SectionBanner, SpoilerSwitch } from "./gta6-parts";
import type { Gta6Mutate } from "./gta6-sections";

type Gta6MissionsProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
};

export function Gta6Missions({ progress, mutate }: Gta6MissionsProps) {
  const next = nextGta6Mission(progress);
  const current = currentGta6Chapter(progress);
  const done = gta6StoryDone(progress);
  return (
    <div className="gta-stack">
      <SectionBanner
        title="Story"
        value={next ? `Kapitel ${current.number} · ${current.place}` : "Alle Kapitel geschafft"}
        region={current.region}
        phase="sunset"
      />
      <ChapterBar progress={progress} />
      <PositionPicker progress={progress} mutate={mutate} open={done === 0} />
      <SpoilerSwitch
        on={progress.guide.spoilers}
        onChange={(on) => mutate((draft) => setGta6Spoilers(draft, on))}
      />
      <div className="gta-chapter-list">
        {GTA6_CHAPTERS.map((chapter) => (
          <ChapterFold
            key={chapter.number}
            chapter={chapter}
            progress={progress}
            mutate={mutate}
            current={next !== null && chapter.number === current.number}
          />
        ))}
      </div>
      <p className="gta-note">
        In einem Kapitel sind oft mehrere Missionen gleichzeitig offen. Hake sie in der Reihenfolge
        ab, in der du sie spielst.
      </p>
      <OwnGoals progress={progress} mutate={mutate} />
    </div>
  );
}

/** Statt 92 Haken: Kapitel wählen, bis zur eigenen Mission zählen, fertig. */
function PositionPicker({
  progress,
  mutate,
  open,
}: Gta6MissionsProps & {
  open: boolean;
}) {
  const id = useId();
  const [chapter, setChapter] = useState(() => currentGta6Chapter(progress).number);
  const [index, setIndex] = useState(0);
  const [before, setBefore] = useState<string[] | null>(null);
  // Nur der Anfangszustand: Bestätigung und „Rückgängig“ sollen nach dem Setzen stehen bleiben.
  const [startsOpen] = useState(open);
  const missions = gta6ChapterMissions(chapter);
  const mission = missions[Math.min(index, missions.length - 1)];
  const guess = progress.storyPercent > 0 && gta6StoryDone(progress) === 0;
  const step = (move: number) =>
    setIndex((value) => Math.min(missions.length - 1, Math.max(0, value + move)));

  return (
    <details className="gta-panel gta-position" open={startsOpen || undefined}>
      <AloDisclosureSummary title="Wo bist du gerade?" />
      <div className="gta-position-body">
        <p>
          {guess
            ? `Bisher stand hier ${progress.storyPercent} %. Wähle deine Mission, dann zählt Alo genau.`
            : "Wähle deine aktuelle Mission. Alles davor wird abgehakt."}
        </p>
        <div className="gta-segments" role="group" aria-label="Kapitel">
          {GTA6_CHAPTERS.map(({ number }) => (
            <button
              key={number}
              type="button"
              aria-label={`Kapitel ${number}`}
              aria-pressed={number === chapter}
              onClick={() => {
                setChapter(number);
                setIndex(0);
              }}
            >
              {number}
            </button>
          ))}
        </div>
        <div className="gta-stepper">
          <button type="button" aria-label="Eine Mission zurück" onClick={() => step(-1)}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <p id={id} aria-live="polite">
            <small>
              Mission {missions.indexOf(mission) + 1} von {missions.length}
            </small>
            <strong>{mission.title}</strong>
          </p>
          <button type="button" aria-label="Eine Mission weiter" onClick={() => step(1)}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="gta-actions">
          <button
            type="button"
            className="gta-primary"
            aria-describedby={id}
            onClick={() => {
              setBefore(progress.guide.missions);
              mutate((draft) => setGta6StoryPosition(draft, mission.id));
            }}
          >
            Hier bin ich
          </button>
          {before && (
            <button
              type="button"
              className="gta-secondary"
              onClick={() => {
                mutate((draft) => {
                  for (const { id: entry } of [...GTA6_STORY, ...GTA6_MISSABLES]) {
                    if (draft.guide.missions.includes(entry) !== before.includes(entry))
                      toggleGta6StoryMission(draft, entry);
                  }
                });
                setBefore(null);
              }}
            >
              Rückgängig
            </button>
          )}
        </div>
        <p role="status" className="gta-note">
          {before ? `${gta6StoryDone(progress)} von ${GTA6_STORY_TOTAL} Missionen abgehakt.` : ""}
        </p>
      </div>
    </details>
  );
}

function ChapterFold({
  chapter,
  progress,
  mutate,
  current,
}: Gta6MissionsProps & { chapter: Gta6Chapter; current: boolean }) {
  const missions = gta6ChapterMissions(chapter.number);
  const checked = new Set(progress.guide.missions);
  const done = missions.filter(({ id }) => checked.has(id)).length;
  const reached = current || done > 0 || progress.guide.spoilers;
  const [open, setOpen] = useState(false);
  const covered = missions.filter((mission) => !isGta6MissionVisible(progress, mission)).length;
  const shown = open
    ? missions
    : missions.filter((mission) => isGta6MissionVisible(progress, mission));
  const extras = GTA6_MISSABLES.filter((entry) => entry.chapter === chapter.number);
  return (
    <details className="gta-panel" open={current || undefined} data-current={current || undefined}>
      <summary className="alo-disclosure-summary gta-chapter-summary">
        <span className="gta-chapter-number" data-done={done === missions.length || undefined}>
          {chapter.number}
        </span>
        <span className="alo-disclosure-label">
          <strong>{reached ? chapter.title : `Kapitel ${chapter.number}`}</strong>
          <small>{reached ? chapter.place : "Noch verdeckt"}</small>
        </span>
        <span className="alo-disclosure-meta">
          {done}/{missions.length}
        </span>
      </summary>
      <ul className="gta-rows">
        {shown.map((mission) => {
          return (
            <li key={mission.id}>
              <CheckRow
                done={checked.has(mission.id)}
                onToggle={() => mutate((draft) => toggleGta6StoryMission(draft, mission.id))}
                title={mission.title}
                detail={`${whoLabel(mission.who)} · ${mission.where}`}
                aside={
                  GTA6_NO_RETURN[mission.id] && (
                    <span className="gta-tag" data-warn="">
                      <TriangleAlert size={13} aria-hidden="true" /> Kein Zurück
                    </span>
                  )
                }
              />
            </li>
          );
        })}
        {covered > 0 && !open && (
          <li>
            <button type="button" className="gta-row" onClick={() => setOpen(true)}>
              <span className="gta-check" aria-hidden="true">
                <EyeOff size={14} />
              </span>
              <span className="gta-row-text">
                <span className="gta-row-title">
                  {covered === 1 ? "1 verdeckte Mission" : `${covered} verdeckte Missionen`}
                </span>
                <small>Antippen zum Aufdecken</small>
              </span>
            </button>
          </li>
        )}
      </ul>
      {reached && extras.length > 0 && (
        <>
          <h3 className="gta-subhead">Verschwindet später</h3>
          <ul className="gta-rows">
            {extras.map((entry) => (
              <li key={entry.id}>
                <CheckRow
                  done={checked.has(entry.id)}
                  onToggle={() => mutate((draft) => toggleGta6StoryMission(draft, entry.id))}
                  title={entry.title}
                  detail={entry.hint}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

function OwnGoals({ progress, mutate }: Gta6MissionsProps) {
  const [title, setTitle] = useState("");
  const groups = groupGta6MissionsByChapter(progress);
  return (
    <details className="gta-panel">
      <AloDisclosureSummary title="Eigene Ziele" meta={progress.missions.length || undefined} />
      <form
        className="gta-form"
        aria-label="Ziel hinzufügen"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return;
          mutate((draft) => addGta6Mission(draft, title, "Allgemein"));
          setTitle("");
        }}
      >
        <label className="sr-only" htmlFor="gta6-mission-title">
          Eigenes Ziel
        </label>
        <input
          id="gta6-mission-title"
          placeholder="Zum Beispiel: Boot kaufen"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <button type="submit" className="gta-primary" disabled={!title.trim()}>
          Hinzufügen
        </button>
      </form>
      {groups.map((group) => (
        <section key={group.chapter} aria-label={`Ziele: ${group.chapter}`}>
          {groups.length > 1 && <h3 className="gta-subhead">{group.chapter}</h3>}
          <ul className="gta-rows">
            {group.missions.map((mission) => (
              <li key={mission.id} className="gta-row-with-action">
                <CheckRow
                  done={mission.done}
                  onToggle={() => mutate((draft) => toggleGta6Mission(draft, mission.id))}
                  title={mission.title}
                />
                <button
                  type="button"
                  className="gta-icon-button"
                  aria-label={`Ziel ${mission.title} löschen`}
                  onClick={() => mutate((draft) => removeGta6Mission(draft, mission.id))}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  );
}
