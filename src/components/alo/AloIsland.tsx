import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";
import { ALO_LISTS_EVENT } from "@/lib/alo-lists";
import { openAloTool } from "@/lib/alo-tools";
import { feedbackTap } from "@/lib/feedback";
import { readRunning, minimizedCallItem, isIslandItemOnPage, type IslandItem } from "@/lib/island";
import {
  endMiraVoice,
  getMiraVoice,
  makeMiraVoiceSmall,
  miraVoiceItem,
  subscribeMiraVoice,
} from "@/lib/mira-voice-session";
import { X } from "lucide-react";
import { useCalls } from "@/components/calls/CallProvider";
import { CONTROL_CENTER } from "@/lib/island-events";
import { getWorkingModes, subscribeWorkingModes } from "@/lib/mira-modes";
import { ISLAND_ICONS } from "./island-icons";
import { IslandClock } from "./IslandParts";
import { lazyPart } from "./lazy-part";
import "./island.css";

const ControlCenter = lazyPart(() => import("./ControlCenter").then((part) => part.ControlCenter), {
  when: ({ open }) => open,
});

/** What goes on, looked up again whenever it can have changed. */
function useRunning(userId: string, pathname: string) {
  const modes = useSyncExternalStore(subscribeWorkingModes, getWorkingModes, getWorkingModes);
  const [items, setItems] = useState<IslandItem[]>([]);
  useEffect(() => {
    const look = () => {
      if (document.hidden) return;
      const next = readRunning(userId, modes);
      setItems((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    };
    look();
    // A timer started in one of the tools does not announce itself.
    const timer = window.setInterval(look, 2_000);
    window.addEventListener(ALO_LISTS_EVENT, look);
    window.addEventListener("storage", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ALO_LISTS_EVENT, look);
      window.removeEventListener("storage", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [userId, pathname, modes]);
  return items;
}

/** A small island above the page, only there while something goes on. */
export function AloIsland({ userId, pathname }: { userId: string; pathname: string }) {
  const router = useRouter();
  const running = useRunning(userId, pathname);
  const { inCall, minimizedCall, restoreActiveCall } = useCalls();
  const voice = useSyncExternalStore(subscribeMiraVoice, getMiraVoice, getMiraVoice);
  const live = minimizedCallItem(minimizedCall) ?? miraVoiceItem(voice);
  const items: IslandItem[] = live ? [live, ...running] : running;
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(CONTROL_CENTER, show);
    return () => {
      window.removeEventListener(CONTROL_CENTER, show);
      window.clearTimeout(timer.current);
    };
  }, []);
  // Mira never listens in on a call, and never without this island above the page.
  useEffect(() => {
    if (inCall) endMiraVoice();
  }, [inCall]);
  useEffect(() => endMiraVoice, [userId]);
  const go = ({ go: way }: IslandItem) => {
    setOpen(false);
    if ("activeCall" in way) restoreActiveCall();
    else if ("talk" in way) {
      if (pathname !== "/ai") {
        // It stays on the island until the page that shows it is really there.
        window.sessionStorage.setItem("alo-open-mira", voice.chatId);
        void router.navigate({ to: "/ai" }).then(() => {
          if (router.state.location.pathname === "/ai") makeMiraVoiceSmall(false);
        });
      } else makeMiraVoiceSmall(false);
    } else if ("href" in way) void router.navigate({ href: way.href });
    else if ("tool" in way) openAloTool(way.tool);
    else window.dispatchEvent(new CustomEvent("alo-open", { detail: way.workspace }));
  };
  const hold = () => {
    window.clearTimeout(timer.current);
    feedbackTap();
    setOpen(true);
  };
  // On the page itself one sees it anyway.
  const shown = items.filter((item) => !isIslandItemOnPage(item, pathname));
  const first = shown[0];
  const Icon = first && ISLAND_ICONS[first.kind];
  return (
    <>
      {first && Icon && (
        <aside className="alo-island" aria-label="Läuft gerade">
          <button
            key={first.id}
            type="button"
            data-kind={first.kind}
            data-alo-call-restore={first.kind === "call" ? "" : undefined}
            title={
              first === live
                ? "Gespräch öffnen; für Kontrollzentrum gedrückt halten"
                : "Für das Kontrollzentrum gedrückt halten oder Umschalt+F10"
            }
            aria-keyshortcuts="Shift+F10"
            onPointerDown={(event) => {
              held.current = false;
              if (event.button !== 0) return;
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => {
                held.current = true;
                hold();
              }, 480);
            }}
            onPointerUp={() => window.clearTimeout(timer.current)}
            onPointerCancel={() => window.clearTimeout(timer.current)}
            onPointerLeave={() => window.clearTimeout(timer.current)}
            onContextMenu={(event) => {
              event.preventDefault();
              held.current = true;
              hold();
            }}
            onKeyDown={(event) => {
              if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
              event.preventDefault();
              hold();
            }}
            onClick={(event) => {
              // The end of a long press is not a tap.
              if (held.current && event.detail) return void (held.current = false);
              if (first === live) go(first);
              else if (shown.length > 1) setOpen(true);
              else go(first);
            }}
          >
            <Icon aria-hidden="true" />
            <span>{first.label}</span>
            <span className="sr-only">, {first.detail}</span>
            {first.clock && <IslandClock {...first.clock} />}
            {shown.length > 1 && (
              <b>
                +{shown.length - 1}
                <span className="sr-only"> weitere</span>
              </b>
            )}
          </button>
          {first.kind === "talk" && (
            <button
              type="button"
              className="alo-island-end"
              aria-label="Gespräch mit Mira beenden"
              title="Gespräch mit Mira beenden"
              onClick={() => {
                feedbackTap();
                endMiraVoice();
              }}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </aside>
      )}
      <ControlCenter userId={userId} running={items} open={open} onOpenChange={setOpen} go={go} />
    </>
  );
}
