import { useState } from "react";
import { EyeOff, Trophy } from "lucide-react";
import { GTA6_GOALS } from "@/lib/gta6-completion";
import {
  formatGta6Count,
  gta6GoalValue,
  gta6TrophiesDone,
  gta6TrophyState,
  toggleGta6Trophy,
} from "@/lib/gta6-guide";
import type { Gta6Progress } from "@/lib/gta6-progress";
import {
  GTA6_TROPHIES,
  GTA6_TROPHY_GRADES,
  type Gta6Trophy,
  type Gta6TrophyGrade,
} from "@/lib/gta6-trophies";
import { CheckRow, Meter, SectionBanner, Segments } from "./gta6-parts";
import type { Gta6Mutate } from "./gta6-sections";

const views = [
  ["open", "Offen"],
  ["done", "Geschafft"],
  ["all", "Alle"],
] as const;

const points = new Intl.NumberFormat("de-DE");

function Cup({ grade, size = 17 }: { grade: Gta6TrophyGrade; size?: number }) {
  return (
    <span className="gta-cup" data-grade={grade}>
      <Trophy size={size} aria-hidden="true" />
    </span>
  );
}

export function Gta6Trophies({ progress, mutate }: { progress: Gta6Progress; mutate: Gta6Mutate }) {
  const [view, setView] = useState<(typeof views)[number][0]>("open");
  const [revealed, setRevealed] = useState<readonly string[]>([]);
  const rows = GTA6_TROPHIES.map((trophy) => ({
    trophy,
    state: gta6TrophyState(progress, trophy),
  }));
  const shown = rows.filter(
    ({ state }) => view === "all" || (view === "done") === (state !== "open"),
  );
  const earned = rows
    .filter(({ state }) => state !== "open")
    .reduce((sum, { trophy }) => sum + trophy.points, 0);

  const goalOf = (trophy: Gta6Trophy) => {
    const goal = trophy.goal && GTA6_GOALS.find(({ id }) => id === trophy.goal![0]);
    return goal ? { goal, value: gta6GoalValue(progress, goal), target: trophy.goal![1] } : null;
  };

  return (
    <div className="gta-stack">
      <SectionBanner
        title="Trophäen"
        value={`${gta6TrophiesDone(progress)} von ${GTA6_TROPHIES.length} · ${points.format(earned)} von 1.000 Punkten auf der Xbox`}
        region="vice-city"
        phase="night"
      />
      <ul className="gta-grades" aria-label="Trophäen nach Stufe">
        {GTA6_TROPHY_GRADES.map((grade) => {
          const all = rows.filter(({ trophy }) => trophy.grade === grade);
          return (
            <li key={grade}>
              <Cup grade={grade} size={20} />
              <strong>
                {all.filter(({ state }) => state !== "open").length}/{all.length}
              </strong>
              <small>{grade}</small>
            </li>
          );
        })}
      </ul>
      <Segments label="Trophäen anzeigen" options={views} value={view} onChange={setView} />
      {shown.length === 0 ? (
        <p className="gta-panel gta-empty">
          {view === "done"
            ? "Noch keine Trophäe abgehakt. Tippe eine an, sobald du sie hast."
            : "Du hast alle Trophäen. Glückwunsch!"}
        </p>
      ) : (
        <ul className="gta-panel gta-rows">
          {shown.map(({ trophy, state }) => {
            const covered =
              trophy.hidden &&
              state === "open" &&
              !progress.guide.spoilers &&
              !revealed.includes(trophy.id);
            const link = state === "open" ? goalOf(trophy) : null;
            if (covered)
              return (
                <li key={trophy.id}>
                  <button
                    type="button"
                    className="gta-row"
                    onClick={() => setRevealed((ids) => [...ids, trophy.id])}
                  >
                    <span className="gta-check" aria-hidden="true">
                      <EyeOff size={14} />
                    </span>
                    <span className="gta-row-text">
                      <span className="gta-row-title">Versteckte Trophäe</span>
                      <small>Antippen zum Aufdecken</small>
                    </span>
                    <Cup grade={trophy.grade} />
                  </button>
                </li>
              );
            return (
              <li key={trophy.id}>
                <CheckRow
                  done={state !== "open"}
                  onToggle={
                    state === "derived"
                      ? undefined
                      : () => mutate((draft) => toggleGta6Trophy(draft, trophy.id))
                  }
                  title={trophy.name}
                  detail={
                    <>
                      {trophy.text}
                      {state === "derived" && " Von Alo aus deinem Stand erkannt."}
                      {link && link.value > 0 && (
                        <span className="gta-row-meter">
                          <Meter value={link.value} max={link.target} />
                          {formatGta6Count(link.goal, link.value)} von{" "}
                          {formatGta6Count(link.goal, link.target)}
                        </span>
                      )}
                    </>
                  }
                  aside={
                    <>
                      <span className="sr-only">{trophy.grade}</span>
                      <Cup grade={trophy.grade} />
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
