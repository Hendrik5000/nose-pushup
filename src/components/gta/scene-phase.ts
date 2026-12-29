export type ScenePhase = "dawn" | "day" | "sunset" | "night";

export const SCENE_PHASES: readonly ScenePhase[] = ["dawn", "day", "sunset", "night"];

export function scenePhase(hour: number): ScenePhase {
  if (hour >= 5 && hour < 9) return "dawn";
  if (hour >= 9 && hour < 17) return "day";
  if (hour >= 17 && hour < 21) return "sunset";
  return "night";
}
