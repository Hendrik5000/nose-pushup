import { SKILLS, type SkillId } from "@/lib/life-rpg";
import { SKILL_ICONS } from "./life-skills";
import "./life-look.css";

const METALS = ["", "Bronze", "Silber", "Gold"];

/** A medal from the character: the ability as its picture, the metal as its rank. */
export function LifeBadge({ id, named }: { id: string; named?: boolean }) {
  const [, skill, tier] = id.split("-");
  if (!Object.hasOwn(SKILLS, skill)) return null;
  const Icon = SKILL_ICONS[skill as SkillId];
  const label = `${SKILLS[skill as SkillId].name} in ${METALS[Number(tier)]}`;
  return (
    <span className="life-badge" data-tier={tier} title={label}>
      <Icon aria-hidden="true" />
      {named && <span>{label}</span>}
    </span>
  );
}
