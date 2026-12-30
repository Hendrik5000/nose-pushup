import type { ComponentType } from "react";
import type { ArcadeGameId } from "@/lib/arcade";
import { Logic, Memory, Odd, Quiz, React3, Sums, Timing, type GameProps } from "./ArcadeGames";

export const GAME_PARTS: Record<ArcadeGameId, ComponentType<GameProps>> = {
  react: React3,
  timing: Timing,
  memory: Memory,
  sums: Sums,
  logic: Logic,
  odd: Odd,
  quiz: Quiz,
};
