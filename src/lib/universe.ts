import type { SkillId } from "./life-rpg";

/** The apps as planets. `orbit` is the distance from the middle, `at` the place on it in degrees. */
export const PLANETS = [
  { id: "mira", name: "Mira", href: "/ai", skill: "mind", orbit: 0, at: 20, size: 1.15 },
  {
    id: "training",
    name: "Training",
    href: "/training",
    skill: "strength",
    orbit: 0,
    at: 110,
    size: 1.1,
  },
  { id: "nexus", name: "Nexus", href: "/chat", skill: "social", orbit: 0, at: 200, size: 1.1 },
  { id: "games", name: "Spiele", href: "/games", skill: "strategy", orbit: 0, at: 290, size: 1.1 },
  { id: "health", name: "Health", href: "/health", skill: "discipline", orbit: 1, at: 0, size: 1 },
  {
    id: "dashboard",
    name: "Dashboard",
    href: "/dashboard",
    skill: "discipline",
    orbit: 1,
    at: 72,
    size: 0.9,
  },
  { id: "battle", name: "Battle", href: "/battle", skill: "strength", orbit: 1, at: 144, size: 1 },
  { id: "tools", name: "Werkzeuge", href: "/tools", skill: "creative", orbit: 1, at: 216, size: 1 },
  {
    id: "sport",
    name: "Alo Sports",
    href: "/sports",
    skill: "social",
    orbit: 1,
    at: 288,
    size: 0.9,
  },
  {
    id: "marketplace",
    name: "Marketplace",
    href: "/marketplace",
    skill: "creative",
    orbit: 2,
    at: 36,
    size: 0.9,
  },
  {
    id: "alarm",
    name: "Wecker",
    href: "/alarm",
    skill: "discipline",
    orbit: 2,
    at: 108,
    size: 0.8,
  },
  { id: "browser", name: "Browser", href: "/browser", skill: "mind", orbit: 2, at: 180, size: 0.9 },
  { id: "coach", name: "Coach", href: "/coach", skill: "strength", orbit: 2, at: 252, size: 0.8 },
  {
    id: "alo-code",
    name: "Alo Code",
    href: "/alo-code",
    skill: "mind",
    orbit: 2,
    at: 324,
    size: 0.8,
  },
] as const satisfies readonly {
  id: string;
  name: string;
  href: string;
  skill: SkillId;
  orbit: 0 | 1 | 2;
  at: number;
  size: number;
}[];
export type Planet = (typeof PLANETS)[number];

/** How far each orbit lies from the middle; friends fly on the last one. */
export const ORBITS = [0.42, 0.68, 0.94, 1.18] as const;
export const FRIEND_ORBIT = 3;
export const MAX_FRIENDS = 8;
export const TILT = { min: 12, max: 78, first: 40 };
const REACH = 1.2;

/** Where something stands on the screen, from -1 to 1, and how near it is. */
export function placeOf(orbit: number, at: number, turn: number, tilt: number) {
  const angle = ((at + turn) * Math.PI) / 180;
  const pitch = (tilt * Math.PI) / 180;
  const x = (ORBITS[orbit] / REACH) * Math.cos(angle);
  const deep = (ORBITS[orbit] / REACH) * Math.sin(angle);
  const near = deep * Math.cos(pitch);
  const zoom = 1 / (1 - near * 0.28);
  return { x: x * zoom, y: deep * Math.sin(pitch) * zoom, near, zoom };
}
/** The turn that brings a place to the front. */
export const frontTurn = (at: number) => (450 - at) % 360;

/** What a skill has unlocked for its planets. */
export const LOOKS = [
  { level: 3, name: "Ring" },
  { level: 6, name: "Mond" },
  { level: 10, name: "Leuchten" },
] as const;
export const looksAt = (level: number) => LOOKS.filter((look) => level >= look.level);
export const nextLook = (level: number) => LOOKS.find((look) => level < look.level);
