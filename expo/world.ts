import { chance } from "./world-chance.ts";
import { SKILL_IDS, type LifeSkill, type SkillId } from "./life-rpg.ts";

/** What each ability builds on the island: one more for every level. */
export const WORLD_THINGS: Record<SkillId, { one: string; many: string }> = {
  strength: { one: "Berg", many: "Berge" },
  mind: { one: "Turm", many: "Türme" },
  strategy: { one: "Burg", many: "Burgen" },
  social: { one: "Haus", many: "Häuser" },
  creative: { one: "Windrad", many: "Windräder" },
  discipline: { one: "Baum", many: "Bäume" },
};
export type WorldThing = {
  skill: SkillId;
  x: number;
  y: number;
  size: number;
  /** 0 to 1, so that no two look quite the same. */
  mood: number;
};

/** The island in a picture of 400 by 300, the ground lies at an angle. */
export const WORLD = { x: 200, y: 178, flat: 0.52 };
/** Half the width of the island. It grows with everything together and never fills the sea. */
export const worldReach = (skills: readonly LifeSkill[]) =>
  78 + 92 * (1 - Math.exp(-skills.reduce((sum, skill) => sum + skill.level - 1, 0) / 22));

/** Each ability has its own sixth of the island. The same levels always give the same world. */
export function worldOf(skills: readonly LifeSkill[]): WorldThing[] {
  const reach = worldReach(skills);
  return skills
    .flatMap((skill) => {
      const next = chance(`world ${skill.id}`);
      const middle = (SKILL_IDS.indexOf(skill.id) / SKILL_IDS.length) * Math.PI * 2 - 2.6;
      return Array.from({ length: skill.level }, (_, index): WorldThing => {
        const way = Math.sqrt((index + 0.7) / Math.max(4, skill.level)) * 0.84;
        const turn = middle + (next() - 0.5) * 0.86;
        const mood = next();
        return {
          skill: skill.id,
          x: WORLD.x + Math.cos(turn) * way * reach,
          y: WORLD.y + Math.sin(turn) * way * reach * WORLD.flat,
          size: 0.82 + Math.min(0.5, (skill.level - index) * 0.05) + mood * 0.12,
          mood,
        };
      });
    })
    .sort((a, b) => a.y - b.y);
}
export type SkyTime = "morning" | "day" | "evening" | "night";
export function skyAt(hour: number): SkyTime {
  if (hour < 6 || hour >= 21) return "night";
  if (hour < 9) return "morning";
  return hour < 18 ? "day" : "evening";
}
