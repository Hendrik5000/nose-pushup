import {
  AudioLines,
  Castle,
  CodeXml,
  Dumbbell,
  Focus,
  ListChecks,
  Mail,
  Phone,
  Swords,
  Timer,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { IslandItem } from "@/lib/island";

export const ISLAND_ICONS: Record<IslandItem["kind"], LucideIcon> = {
  focus: Focus,
  workout: Dumbbell,
  race: Timer,
  agent: ListChecks,
  code: CodeXml,
  capsule: Mail,
  duel: Zap,
  boss: Swords,
  call: Phone,
  talk: AudioLines,
  chess: Castle,
};
