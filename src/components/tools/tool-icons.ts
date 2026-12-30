import {
  BookHeart,
  CalendarClock,
  Dumbbell,
  Flame,
  GraduationCap,
  Hourglass,
  Metronome,
  MoonStar,
  Ruler,
  ShoppingBasket,
  Trophy,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import type { AloToolId } from "@/lib/alo-tools";

export const TOOL_ICONS: Record<AloToolId, LucideIcon> = {
  max: Trophy,
  plates: Dumbbell,
  warmup: Flame,
  metronome: Metronome,
  body: Ruler,
  sleepfit: MoonStar,
  grades: GraduationCap,
  cards: WalletCards,
  freetime: CalendarClock,
  shopping: ShoppingBasket,
  countdown: Hourglass,
  diary: BookHeart,
};
