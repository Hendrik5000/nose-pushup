import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Lock } from "lucide-react";
import { ExerciseFigure } from "@/components/training/ExerciseFigure";
import {
  CALI_PATHS,
  getRecommendedSkill,
  getSkillStatus,
  skillProgress,
  type CaliPath,
  type CaliSkill,
} from "@/lib/calisthenics";
import { wholeWords } from "@/lib/whole-words";
import "./calisthenics.css";

type Bests = Record<string, number>;

const amount = (value: number, { unit }: CaliSkill) =>
  `${value}\u00a0${unit === "seconds" ? "s" : "Wdh."}`;

const masteredIn = (path: CaliPath, bests: Bests) =>
  path.skills.filter((skill) => getSkillStatus(bests, skill) === "mastered").length;

/** The three paths. Each has its own colour and shows what waits at its end. */
export function CaliPaths({
  active,
  bests,
  onSelect,
}: {
  active: number;
  bests: Bests;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="cali-paths" role="group" aria-label="Weg wählen">
      {CALI_PATHS.map((path, index) => {
        const mastered = masteredIn(path, bests);
        return (
          <button
            key={path.id}
            type="button"
            data-cali={path.id}
            data-figure-card
            aria-pressed={active === index}
            aria-label={`${path.name}, ${mastered} von ${path.skills.length} gemeistert`}
            onClick={() => onSelect(index)}
          >
            <span className="cali-stage">
              <ExerciseFigure id={path.id} />
            </span>
            <span>{path.name}</span>
            <small>
              {mastered} / {path.skills.length}
            </small>
          </button>
        );
      })}
    </div>
  );
}

/** One path from the first step to the last. What can be trained now is large, the rest a line. */
export function CaliSkillTree({ path, bests }: { path: CaliPath; bests: Bests }) {
  const recommended = getRecommendedSkill(bests, path);
  return (
    <section className="cali-tree" data-cali={path.id} aria-label={`Weg: ${path.name}`}>
      <ol>
        {path.skills.map((skill, index) => {
          const status = getSkillStatus(bests, skill);
          const best = bests[skill.id] ?? 0;
          const before = path.skills.find(({ id }) => id === skill.prerequisite);
          const link = (
            <Link to="/cali-workout/$skillId" params={{ skillId: skill.id }}>
              {status === "mastered" ? "Üben" : "Trainieren"}
              <span className="sr-only">: {skill.name}</span>
              <ArrowRight aria-hidden="true" />
            </Link>
          );
          return (
            <li
              key={skill.id}
              className="cali-skill-card"
              data-fit-status={status}
              style={{ "--i": index } as CSSProperties}
            >
              <span className="cali-node" aria-hidden="true">
                {status === "mastered" ? <Check /> : status === "locked" ? <Lock /> : index + 1}
              </span>
              {status === "active" ? (
                <div className="cali-step">
                  {skill.id === recommended.id && <p className="cali-hint">Heute empfohlen</p>}
                  <h3>{wholeWords(skill.name)}</h3>
                  <p>{wholeWords(skill.description)}</p>
                  <div className="cali-progress">
                    <p>
                      <span>
                        {best > 0 ? (
                          <>
                            Bestwert <strong>{amount(best, skill)}</strong>
                          </>
                        ) : (
                          "Noch kein Bestwert"
                        )}
                      </span>
                      <span>Ziel {amount(skill.mastery_threshold, skill)}</span>
                    </p>
                    <div>
                      <i data-fill style={{ width: `${skillProgress(bests, skill) * 100}%` }} />
                    </div>
                  </div>
                  <p>
                    <strong>Tipp:</strong> {skill.tip}
                  </p>
                  {link}
                </div>
              ) : (
                <div className="cali-line">
                  <div>
                    <h3>{wholeWords(skill.name)}</h3>
                    <p>
                      {status === "mastered"
                        ? `Gemeistert · Bestwert ${amount(best, skill)}`
                        : `Ab ${amount(skill.unlock_threshold, before ?? skill)} ${wholeWords(before?.name ?? "")}`}
                    </p>
                  </div>
                  {status === "mastered" && link}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
