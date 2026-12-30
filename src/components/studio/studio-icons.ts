import {
  AudioLines,
  Backpack,
  BookOpen,
  Clipboard,
  Crop,
  Dices,
  Files,
  Inbox,
  MessageSquareQuote,
  PencilLine,
  QrCode,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { Tool } from "@/lib/studio";

export const STUDIO_ICONS: Record<Tool, LucideIcon> = {
  check: AudioLines,
  pdf: Files,
  image: Crop,
  inbox: Inbox,
  qr: QrCode,
  study: BookOpen,
  prompts: MessageSquareQuote,
  recipes: Utensils,
  board: PencilLine,
  travel: Backpack,
  score: Dices,
  clip: Clipboard,
};
