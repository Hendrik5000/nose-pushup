import { useState, type CSSProperties } from "react";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { SKILL_ICONS, skillTone } from "@/components/profile/life-skills";
import { useLife } from "@/hooks/useLife";
import { lifeLevel, MAX_SKILL, SKILLS, type LifeSkill, type SkillId } from "@/lib/life-rpg";
import { skyAt, WORLD, WORLD_THINGS, worldOf, worldReach, type WorldThing } from "@/lib/world";
import { LifeSourceNotice } from "./LifeSourceNotice";
import type { ToolProps } from "./ToolKit";
import "./life.css";
import "./world.css";

const SHAPES: Record<SkillId, (mood: number) => React.ReactNode> = {
  strength: () => (
    <>
      <path d="M-20 0 -3-32 4-22 9-28 22 0Z" fill="#8a8f9e" />
      <path d="M-3-32 4-22 9-28 22 0H3Z" fill="#6b7080" />
      <path d="M-3-32-9-20-4-22 0-18 4-22Z" fill="#fff" />
    </>
  ),
  mind: (mood) => (
    <>
      <path d="M-7 0V-34H7V0Z" fill="#cbb7ee" />
      <path d="M0 0V-34H7V0Z" fill="#a68fd3" />
      <path d="M-10-33 0-48 10-33Z" fill="#6a4fb0" />
      <path d="M-4-26H-1V-20H-4ZM2-16H5V-10H2Z" fill={mood > 0.4 ? "#ffe08a" : "#54408c"} />
    </>
  ),
  strategy: () => (
    <>
      <path d="M-15 0V-20H-11V-16H-7V-20H-3V-16H3V-20H7V-16H11V-20H15V0Z" fill="#dca6cf" />
      <path d="M3 0V-20H7V-16H11V-20H15V0Z" fill="#b97cab" />
      <path d="M-4 0V-7A4 4 0 0 1 4-7V0Z" fill="#5b2f52" />
      <path d="M0-16V-31L10-27 1-23" fill="#e5487d" stroke="#5b2f52" strokeWidth="1.2" />
    </>
  ),
  social: (mood) => (
    <>
      <path d="M-10 0V-14H10V0Z" fill="#fff1dc" />
      <path d="M2 0V-14H10V0Z" fill="#e8cfae" />
      <path d="M-13-13 0-25 13-13Z" fill={mood > 0.5 ? "#e2694f" : "#2f9e85"} />
      <path d="M-7-10H-2V-5H-7Z" fill="#ffcf5c" />
      <path d="M3 0V-8H7V0Z" fill="#7b5333" />
    </>
  ),
  creative: (mood) => (
    <>
      <path d="M-3 0-1.4-28H1.4L3 0Z" fill="#fff" />
      <g transform={`translate(0 -28) rotate(${mood * 90})`} fill="#ff9d76">
        <path d="M0 0-3-15H3ZM0 0 15-3V3ZM0 0 3 15H-3ZM0 0-15 3V-3Z" />
        <circle r="2.4" fill="#c4512d" />
      </g>
    </>
  ),
  discipline: (mood) => (
    <>
      <path d="M-1.6 0V-8H1.6V0Z" fill="#7b5333" />
      <path d="M-9-6 0-19 9-6ZM-7-13 0-26 7-13Z" fill={mood > 0.5 ? "#2f8f57" : "#46a86b"} />
      <path d="M0-19 9-6H0ZM0-26 7-13H0Z" fill="#000" opacity="0.14" />
    </>
  ),
};

function Island({ skills, chosen }: { skills: LifeSkill[]; chosen: SkillId | null }) {
  const reach = worldReach(skills);
  const deep = reach * WORLD.flat;
  const { x, y } = WORLD;
  const sky = skyAt(new Date().getHours());
  const thing = (item: WorldThing, index: number) => (
    <g
      key={index}
      className="world-thing"
      data-quiet={(chosen && chosen !== item.skill) || undefined}
      transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) scale(${item.size.toFixed(2)})`}
    >
      <g style={{ "--turn": Math.min(index, 24) } as CSSProperties}>
        <ellipse cx="3" cy="1" rx="13" ry="4" fill="#000" opacity="0.16" />
        {SHAPES[item.skill](item.mood)}
      </g>
    </g>
  );
  return (
    <svg
      data-picture=""
      className="world"
      data-sky={sky}
      viewBox="0 0 400 300"
      role="img"
      aria-label={`Deine Insel mit ${skills
        .map(({ id, level }) => `${level} ${WORLD_THINGS[id][level === 1 ? "one" : "many"]}`)
        .join(", ")}`}
    >
      <rect className="world-sky" width="400" height="190" />
      <circle className="world-sun" cx="316" cy="52" r="22" />
      {sky === "night" && (
        <path
          d="M40 40h2v2h-2zM92 74h2v2h-2zM150 30h2v2h-2zM206 62h2v2h-2zM250 26h2v2h-2zM366 92h2v2h-2zM24 104h2v2h-2z"
          fill="#fff"
        />
      )}
      <rect className="world-sea" y="118" width="400" height="182" />
      <ellipse cx={x} cy={y + 20} rx={reach + 22} ry={deep + 16} fill="#fff" opacity="0.2" />
      <path
        d={`M${x - reach - 6} ${y}a${reach + 6} ${deep + 4} 0 0 0 ${2 * reach + 12} 0l-22 26a${reach - 16} ${deep - 2} 0 0 1 ${-2 * reach + 32} 0Z`}
        fill="#a9784f"
      />
      <ellipse cx={x} cy={y} rx={reach + 6} ry={deep + 4} fill="#f2d9a0" />
      <ellipse cx={x} cy={y - 2} rx={reach} ry={deep} fill="#7cc46c" />
      <ellipse cx={x - 10} cy={y - 8} rx={reach * 0.72} ry={deep * 0.64} fill="#94d581" />
      {worldOf(skills).map(thing)}
      {sky === "night" && <rect width="400" height="300" fill="#0b1440" opacity="0.32" />}
    </svg>
  );
}

export function WorldTool({ userId }: ToolProps) {
  const { skills, retry } = useLife(userId);
  const [chosen, setChosen] = useState<SkillId | null>(null);
  if (skills === "failed")
    return <LoadProblem onRetry={retry}>Deine Welt ist gerade nicht lesbar.</LoadProblem>;
  if (!skills) return <LoadPlace shape="cards">Deine Welt wird gebaut …</LoadPlace>;
  const shown = skills.find((skill) => skill.id === chosen);
  return (
    <>
      <Island skills={skills} chosen={chosen} />
      <LifeSourceNotice skills={skills} retry={retry} />
      <div className="world-parts" role="group" aria-label="Was wächst wodurch?">
        {skills.map(({ id, level }) => {
          const Icon = SKILL_ICONS[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={chosen === id}
              style={skillTone(id)}
              onClick={() => setChosen(chosen === id ? null : id)}
            >
              <Icon aria-hidden="true" />
              {level} {WORLD_THINGS[id][level === 1 ? "one" : "many"]}
            </button>
          );
        })}
      </div>
      <p role="status">
        {shown
          ? shown.level === MAX_SKILL
            ? `${SKILLS[shown.id].name} ist fertig gebaut.`
            : `${SKILLS[shown.id].from} bringt hier etwas Neues. Noch ${shown.left} Punkte.`
          : `Größe ${lifeLevel(skills).level}. Tippe auf einen Teil und sieh, wodurch er wächst.`}
      </p>
      <p className="tool-note">
        Die Insel wächst aus denselben Fähigkeiten wie dein Charakter. Sie wird nie kleiner, nur
        weil du eine Pause machst.
      </p>
    </>
  );
}
