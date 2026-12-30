import type { CSSProperties } from "react";
import { Brain, Dumbbell, Flame, Palette, Puzzle, Users, type LucideIcon } from "lucide-react";
import { SKILLS, type SkillId } from "@/lib/life-rpg";

export const SKILL_ICONS: Record<SkillId, LucideIcon> = {
  strength: Dumbbell,
  mind: Brain,
  strategy: Puzzle,
  social: Users,
  creative: Palette,
  discipline: Flame,
};
export const skillTone = (id: SkillId) => ({ "--skill-turn": SKILLS[id].turn }) as CSSProperties;
