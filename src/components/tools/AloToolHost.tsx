import { useEffect, useRef, useState, type ComponentType } from "react";
import { UndoBar } from "@/components/alo/UndoBar";
import { lazyPart } from "@/components/alo/lazy-part";
import { ToolIntro } from "@/components/film/FeatureIntro";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { rememberRecentTool } from "@/lib/recent-tool-history";
import {
  ALO_TOOLS,
  isAloTool,
  OPEN_ALO_TOOL,
  type AloToolId,
  type OpenAloTool,
} from "@/lib/alo-tools";
import { TOOL_ICONS } from "./tool-icons";
import type { ToolProps } from "./ToolKit";
import "./tools.css";

const training = () => import("./TrainingTools");
const health = () => import("./HealthTools");
const school = () => import("./SchoolTools");
const daily = () => import("./DailyTools");
const PARTS: Record<AloToolId, ComponentType<ToolProps>> = {
  max: lazyPart(() => training().then((part) => part.MaxTool)),
  plates: lazyPart(() => training().then((part) => part.PlatesTool)),
  warmup: lazyPart(() => training().then((part) => part.WarmupTool)),
  metronome: lazyPart(() => training().then((part) => part.MetronomeTool)),
  race: lazyPart(() => import("./RaceTool").then((part) => part.RaceTool)),
  boss: lazyPart(() => import("./BossTool").then((part) => part.BossTool)),
  wheel: lazyPart(() => import("./WheelTool").then((part) => part.WheelTool)),
  muscles: lazyPart(() => import("./MuscleTool").then((part) => part.MuscleTool)),
  food: lazyPart(() => import("./FoodTool").then((part) => part.FoodTool)),
  body: lazyPart(() => health().then((part) => part.BodyTool)),
  sleepfit: lazyPart(() => health().then((part) => part.SleepFitTool)),
  grades: lazyPart(() => school().then((part) => part.GradesTool)),
  cards: lazyPart(() => school().then((part) => part.CardsTool)),
  freetime: lazyPart(() => school().then((part) => part.FreeTimeTool)),
  shopping: lazyPart(() => daily().then((part) => part.ShoppingTool)),
  countdown: lazyPart(() => daily().then((part) => part.CountdownTool)),
  diary: lazyPart(() => daily().then((part) => part.DiaryTool)),
  arcade: lazyPart(() => import("./ArcadeTool").then((part) => part.ArcadeTool)),
  duel: lazyPart(() => import("./ArcadeTool").then((part) => part.DuelTool)),
  universe: lazyPart(() => import("./UniverseTool").then((part) => part.UniverseTool)),
  spaces: lazyPart(() => import("./SpacesTool").then((part) => part.SpacesTool)),
  world: lazyPart(() => import("./WorldTool").then((part) => part.WorldTool)),
  life: lazyPart(() => import("./LifeTool").then((part) => part.LifeTool)),
  capsule: lazyPart(() => import("./CapsuleTool").then((part) => part.CapsuleTool)),
};

/** Opens a tool above the current page when any part of Alo asks for it. */
export function AloToolHost({ userId }: { userId: string }) {
  const [shown, setShown] = useState<(OpenAloTool & { turn: number }) | null>(null);
  const [open, setOpen] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const [ownerEpoch] = useState(getAloOwnerEpoch);
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<Partial<OpenAloTool>>).detail;
      if (
        !isAloTool(detail?.tool) ||
        getAloOwner() !== userId ||
        getAloOwnerEpoch() !== ownerEpoch
      )
        return;
      const { tool, start } = detail;
      setShown((before) => ({ tool, start, turn: (before?.turn ?? 0) + 1 }));
      setOpen(true);
      rememberRecentTool(userId, ownerEpoch, tool);
    };
    window.addEventListener(OPEN_ALO_TOOL, onOpen);
    return () => window.removeEventListener(OPEN_ALO_TOOL, onOpen);
  }, [userId, ownerEpoch]);
  if (!shown) return null;
  const { name, hint, area } = ALO_TOOLS[shown.tool];
  const Icon = TOOL_ICONS[shown.tool];
  const Part = PARTS[shown.tool];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="alo-tool"
        data-area={area}
        // The name first; a keyboard that jumps up would hide half of the tool.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
      >
        <header>
          <span aria-hidden="true">
            <Icon />
          </span>
          <div>
            <DialogTitle ref={title} tabIndex={-1}>
              {name}
            </DialogTitle>
            <DialogDescription>{hint}</DialogDescription>
          </div>
        </header>
        <div className="alo-tool-body">
          <ToolIntro key={shown.tool} userId={userId} tool={shown.tool} />
          <Part key={shown.turn} userId={userId} start={shown.start} close={() => setOpen(false)} />
        </div>
        <UndoBar />
      </DialogContent>
    </Dialog>
  );
}
