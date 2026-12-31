import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { useRouter } from "@tanstack/react-router";
import { ALO_LISTS_EVENT } from "@/lib/alo-lists";
import { openAloTool } from "@/lib/alo-tools";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { feedbackSuccess, feedbackTap } from "@/lib/feedback";
import {
  isIslandItemOnPage,
  justEnded,
  minimizedCallItem,
  readRunning,
  type IslandItem,
} from "@/lib/island";
import { readLocal, writeLocal } from "@/lib/local-store";
import {
  endMiraVoice,
  getMiraVoice,
  makeMiraVoiceSmall,
  miraVoiceItem,
  subscribeMiraVoice,
} from "@/lib/mira-voice-session";
import { SlidersHorizontal, X } from "lucide-react";
import { useCalls } from "@/components/calls/CallProvider";
import { CONTROL_CENTER, ISLAND_CHANGED } from "@/lib/island-events";
import { getWorkingModes, subscribeWorkingModes } from "@/lib/mira-modes";
import { IslandClock, IslandItems, IslandSign } from "./IslandParts";
import { lazyPart } from "./lazy-part";
import "./island.css";

const ControlCenter = lazyPart(() => import("./ControlCenter").then((part) => part.ControlCenter), {
  when: ({ open }) => open,
});

const TOLD_TIME = 3_600;
const ENDED_TIME = 9_000;

/** What goes on, looked up again whenever it can have changed. */
function useRunning(userId: string, pathname: string) {
  const modes = useSyncExternalStore(subscribeWorkingModes, getWorkingModes, getWorkingModes);
  const [items, setItems] = useState<IslandItem[]>([]);
  const [ended, setEnded] = useState<IslandItem | null>(null);
  const last = useRef<{ userId: string; items: IslandItem[] }>({ userId, items: [] });
  useEffect(() => {
    if (!ended) return;
    const timer = window.setTimeout(() => setEnded(null), ENDED_TIME);
    return () => window.clearTimeout(timer);
  }, [ended]);
  useEffect(() => {
    const look = () => {
      if (document.hidden) return;
      const next = readRunning(userId, modes);
      const over =
        last.current.userId === userId ? justEnded(last.current.items, next, Date.now()) : null;
      if (last.current.userId !== userId) setEnded(null);
      last.current = { userId, items: next };
      if (over) {
        feedbackSuccess();
        setEnded(over);
      }
      setItems((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    };
    look();
    // A timer started in one of the tools does not announce itself.
    const timer = window.setInterval(look, 2_000);
    window.addEventListener(ALO_LISTS_EVENT, look);
    window.addEventListener("storage", look);
    window.addEventListener(ISLAND_CHANGED, look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ALO_LISTS_EVENT, look);
      window.removeEventListener("storage", look);
      window.removeEventListener(ISLAND_CHANGED, look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [userId, pathname, modes]);
  return { items, ended };
}

/** Where the island stands at the edge, from 0 (top) to 1 (just above the dock). */
function useIslandPlace() {
  const [place, setPlace] = useState<number | null>(() => {
    const saved = readLocal<unknown>("island-place", null);
    return typeof saved === "number" && saved >= 0 && saved <= 1 ? saved : null;
  });
  const move = (next: number, keep: boolean) => {
    const at = Math.min(1, Math.max(0, next));
    setPlace(at);
    if (keep) writeLocal("island-place", at);
  };
  return [place, move] as const;
}

/** For a moment it says in words what began or changed; then only the sign is left. */
function useNews(items: IslandItem[]) {
  const [told, setTold] = useState<string | null>(null);
  const known = useRef(new Map<string, string>());
  const now = items.map(({ id, kind, detail }) => [id, kind === "talk" ? "" : detail]);
  const key = JSON.stringify(now);
  useEffect(() => {
    const next = new Map(JSON.parse(key) as [string, string][]);
    const fresh = [...next].find(([id, detail]) => known.current.get(id) !== detail);
    known.current = next;
    if (fresh) setTold(fresh[0]);
  }, [key]);
  useEffect(() => {
    if (!told) return;
    const timer = window.setTimeout(() => setTold(null), TOLD_TIME);
    return () => window.clearTimeout(timer);
  }, [told, key]);
  return told;
}

/**
 * A small island at the right edge, only there while something goes on. It takes no room from the
 * page, can be pushed up and down, and opens to the left.
 */
export function AloIsland({ userId, pathname }: { userId: string; pathname: string }) {
  const router = useRouter();
  const { items: running, ended } = useRunning(userId, pathname);
  const { inCall, minimizedCall, restoreActiveCall } = useCalls();
  const voice = useSyncExternalStore(subscribeMiraVoice, getMiraVoice, getMiraVoice);
  const live = minimizedCallItem(minimizedCall) ?? miraVoiceItem(voice);
  const items: IslandItem[] = live ? [live, ...running] : running;
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const [place, move] = useIslandPlace();
  const edge = useRef<HTMLElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // The end of a long press or of a push is not a tap.
  const held = useRef(false);
  const push = useRef<{ y: number; from: number; room: number; at: number; moved: boolean } | null>(
    null,
  );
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
    setPanel(false);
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
    push.current = null;
    feedbackTap();
    setPanel(false);
    setOpen(true);
  };
  /** Where it stands right now, also before anybody has moved it. */
  const stand = (button: Element) => {
    const all = edge.current!.getBoundingClientRect();
    const own = button.parentElement!.getBoundingClientRect();
    const room = Math.max(1, all.height - own.height);
    return { room, from: (own.top - all.top) / room };
  };
  const drag = (event: PointerEvent<HTMLButtonElement>) => {
    const now = push.current;
    if (!now) return;
    const way = event.clientY - now.y;
    if (!now.moved && Math.abs(way) < 7) return;
    if (!now.moved) {
      now.moved = held.current = true;
      window.clearTimeout(timer.current);
      event.currentTarget.setPointerCapture(event.pointerId);
      setPanel(false);
    }
    now.at = now.from + way / now.room;
    move(now.at, false);
  };
  const drop = () => {
    window.clearTimeout(timer.current);
    // Not what was drawn last: that can be a finger's width behind.
    if (push.current?.moved) move(push.current.at, true);
    push.current = null;
  };
  // On the page itself one sees it anyway.
  const all = ended && !items.some(({ id }) => id === ended.id) ? [...items, ended] : items;
  const shown = all.filter((item) => !isIslandItemOnPage(item, pathname));
  const told = useNews(shown);
  const lead = shown.find(({ id }) => id === told || id === ended?.id) ?? shown[0];
  const wide = Boolean(lead) && !panel && (told === lead.id || ended?.id === lead.id);
  const more = shown.length - 1;
  return (
    <>
      {lead && (
        <aside
          ref={edge}
          className="alo-island"
          aria-label="Läuft gerade"
          data-moved={place === null ? undefined : ""}
          style={place === null ? undefined : ({ "--island-at": place } as CSSProperties)}
        >
          <div>
            <Popover open={panel} onOpenChange={setPanel}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="alo-island-tab"
                  data-kind={lead.kind}
                  data-wide={wide || undefined}
                  data-alo-call-restore={lead.kind === "call" ? "" : undefined}
                  title={
                    lead === live
                      ? "Gespräch öffnen; gedrückt halten für das Kontrollzentrum, ziehen zum Verschieben"
                      : "Gedrückt halten für das Kontrollzentrum, ziehen oder Pfeiltasten zum Verschieben"
                  }
                  aria-keyshortcuts="Shift+F10 ArrowUp ArrowDown"
                  onPointerDown={(event) => {
                    held.current = false;
                    if (event.button !== 0) return;
                    const now = stand(event.currentTarget);
                    push.current = { ...now, at: now.from, y: event.clientY, moved: false };
                    window.clearTimeout(timer.current);
                    timer.current = window.setTimeout(() => {
                      held.current = true;
                      hold();
                    }, 480);
                  }}
                  onPointerMove={drag}
                  onPointerUp={drop}
                  onPointerCancel={drop}
                  onPointerLeave={() => {
                    if (!push.current?.moved) window.clearTimeout(timer.current);
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    held.current = true;
                    hold();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                      event.preventDefault();
                      hold();
                    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                      event.preventDefault();
                      const { from } = stand(event.currentTarget);
                      move(from + (event.key === "ArrowUp" ? -0.05 : 0.05), true);
                    }
                  }}
                  onClick={(event) => {
                    if (held.current && event.detail) {
                      held.current = false;
                      event.preventDefault();
                    } else if (lead === live || lead === ended) {
                      event.preventDefault();
                      go(lead);
                    } else feedbackTap();
                  }}
                >
                  <span className="alo-island-small" key={lead.id}>
                    <IslandSign item={lead} />
                    {lead.clock && <IslandClock {...lead.clock} />}
                  </span>
                  <span className="alo-island-words" aria-hidden="true">
                    <span>
                      <strong>{lead.label}</strong>
                      <small>{lead.detail}</small>
                    </span>
                  </span>
                  <span className="sr-only">
                    {lead.label}, {lead.detail}
                    {more > 0 && `, ${more} weitere`}
                  </span>
                  {more > 0 && <b aria-hidden="true">+{more}</b>}
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="alo-island-panel"
                align="end"
                side="bottom"
                sideOffset={8}
                aria-label="Läuft gerade"
              >
                <IslandItems items={shown} userId={userId} go={go} />
                <button type="button" className="alo-island-centre" onClick={hold}>
                  <SlidersHorizontal aria-hidden="true" />
                  Kontrollzentrum
                </button>
              </PopoverContent>
            </Popover>
            {live?.kind === "talk" && (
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
          </div>
        </aside>
      )}
      <p className="sr-only" role="status">
        {wide && lead.kind !== "talk" ? `${lead.label}, ${lead.detail}` : ""}
      </p>
      <ControlCenter userId={userId} running={items} open={open} onOpenChange={setOpen} go={go} />
    </>
  );
}
