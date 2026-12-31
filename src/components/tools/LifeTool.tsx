import { useState, type CSSProperties } from "react";
import { ChevronDown, LockKeyhole } from "lucide-react";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { CountUp } from "@/components/alo/CountUp";
import { LifeBadge } from "@/components/profile/LifeBadge";
import { SKILL_ICONS, skillTone } from "@/components/profile/life-skills";
import { useLife } from "@/hooks/useLife";
import { saveLifeLook, useLifeLook } from "@/lib/life-look";
import {
  lifeLevel,
  lifeRewards,
  MAX_SKILL,
  SKILLS,
  type LifeReward,
  type LifeSkill,
} from "@/lib/life-rpg";
import { LifeSourceNotice } from "./LifeSourceNotice";
import type { ToolProps } from "./ToolKit";
import "./life.css";

const number = (value: number) => value.toLocaleString("de-DE");

/** Six corners, one for each ability. The ring grows with the strongest one, so none is ever tiny. */
function Web({ skills }: { skills: readonly LifeSkill[] }) {
  const top = Math.max(5, ...skills.map((skill) => skill.level + skill.share));
  const corner = (index: number, share: number) => {
    const turn = ((index * 60 - 90) * Math.PI) / 180;
    return [Math.cos(turn) * 78 * share, Math.sin(turn) * 78 * share] as const;
  };
  const shape = (share: (index: number) => number) =>
    skills
      .map((_, index) =>
        corner(index, share(index))
          .map((v) => v.toFixed(1))
          .join(","),
      )
      .join(" ");
  return (
    <svg data-picture="" className="life-web" viewBox="-104 -104 208 208" aria-hidden="true">
      {[0.33, 0.66, 1].map((share) => (
        <polygon key={share} points={shape(() => share)} />
      ))}
      <polygon
        data-own=""
        points={shape((index) => Math.min(1, (skills[index].level + skills[index].share) / top))}
      />
      {skills.map((skill, index) => {
        const Icon = SKILL_ICONS[skill.id];
        const [x, y] = corner(index, 1.18);
        return (
          <g key={skill.id} style={skillTone(skill.id)} transform={`translate(${x} ${y})`}>
            <circle r="12" />
            <Icon x="-7" y="-7" width="14" height="14" />
          </g>
        );
      })}
    </svg>
  );
}

export function LifeTool({ userId }: ToolProps) {
  const { skills, retry } = useLife(userId);
  const look = useLifeLook(userId);
  const [problem, setProblem] = useState("");
  if (skills === "failed")
    return <LoadProblem onRetry={retry}>Dein Charakter ist gerade nicht lesbar.</LoadProblem>;
  if (!skills) return <LoadPlace shape="rows">Dein Charakter wird geladen …</LoadPlace>;
  const { level, title } = lifeLevel(skills);
  const rewards = lifeRewards(skills);
  const wear = (reward: LifeReward) => {
    const worn = look[reward.kind] === reward.id;
    const saved = saveLifeLook(userId, { ...look, [reward.kind]: worn ? "" : reward.id });
    setProblem(saved ? "" : "Der Speicher auf diesem Gerät ist voll.");
  };
  return (
    <>
      <div className="life-head">
        <Web skills={skills} />
        <p>
          <strong>
            Stufe <CountUp value={level} />
          </strong>
          <span>{title}</span>
        </p>
      </div>
      <LifeSourceNotice skills={skills} retry={retry} />
      <ul className="life-skills">
        {skills.map((skill) => {
          const Icon = SKILL_ICONS[skill.id];
          const { name, from } = SKILLS[skill.id];
          return (
            <li key={skill.id} style={skillTone(skill.id)}>
              <details>
                <summary>
                  <Icon aria-hidden="true" />
                  <span>
                    <strong>{name}</strong>
                    <small>{from}</small>
                  </span>
                  <b>Stufe {skill.level}</b>
                  <ChevronDown aria-hidden="true" />
                  <i
                    style={{ "--share": skill.share } as CSSProperties}
                    role="progressbar"
                    aria-label={`${name} bis zur nächsten Stufe`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(skill.share * 100)}
                  />
                </summary>
                <dl>
                  {skill.sources.map((source) => (
                    <div key={source.label}>
                      <dt>
                        {source.status === "missing"
                          ? source.label
                          : `${number(source.count)} ${source.label}`}
                      </dt>
                      <dd>
                        {source.status === "missing"
                          ? "Nicht verfügbar"
                          : `${number(source.points)} Punkte`}
                        {source.status === "stale" && <small> · Letzter Stand</small>}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p>
                  {skill.level === MAX_SKILL
                    ? "Höchste Stufe erreicht."
                    : `Noch ${number(skill.left)} Punkte bis Stufe ${skill.level + 1}.`}
                </p>
              </details>
            </li>
          );
        })}
      </ul>
      {(["frame", "badge"] as const).map((kind) => {
        const all = rewards.filter((reward) => reward.kind === kind);
        return (
          <section key={kind}>
            <h3>
              {kind === "frame" ? "Rahmen für dein Profilbild" : "Abzeichen"}{" "}
              <small>
                {all.filter((reward) => reward.open).length} von {all.length}
              </small>
            </h3>
            <ul className="life-rewards">
              {all.map((reward) => (
                <li key={reward.id}>
                  <button
                    type="button"
                    disabled={!reward.open}
                    aria-pressed={look[kind] === reward.id}
                    aria-label={reward.open ? reward.name : `${reward.name}, ab ${reward.needs}`}
                    style={reward.skill ? skillTone(reward.skill) : undefined}
                    onClick={() => wear(reward)}
                  >
                    {kind === "frame" ? (
                      <span className="life-frame" data-life-frame={reward.id} />
                    ) : (
                      <LifeBadge id={reward.id} />
                    )}
                    <small>
                      {reward.open ? (
                        kind === "frame" ? (
                          reward.name.replace("Rahmen ", "")
                        ) : (
                          reward.name
                        )
                      ) : (
                        <>
                          <LockKeyhole data-picture="" aria-hidden="true" /> {reward.needs}
                        </>
                      )}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {problem && <p role="alert">{problem}</p>}
      <p className="tool-note">
        Alles wächst aus dem, was du in Alo wirklich gemacht hast. Rahmen und Abzeichen siehst nur
        du, auf deinem Profil.
      </p>
    </>
  );
}
