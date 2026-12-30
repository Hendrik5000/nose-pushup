import { useEffect, useState } from "react";
import {
  CodeXml,
  Dumbbell,
  Focus,
  ListChecks,
  Mail,
  Swords,
  Timer,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { islandClock, type IslandItem } from "@/lib/island";

// eslint-disable-next-line react-refresh/only-export-components -- pictures and clock belong together
export const ISLAND_ICONS: Record<IslandItem["kind"], LucideIcon> = {
  focus: Focus,
  workout: Dumbbell,
  race: Timer,
  agent: ListChecks,
  code: CodeXml,
  capsule: Mail,
  duel: Zap,
  boss: Swords,
};

/** Only the clock itself is drawn anew every second. */
export function IslandClock({ at, down }: { at: number; down: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <time>{islandClock({ at, down }, now)}</time>;
}
