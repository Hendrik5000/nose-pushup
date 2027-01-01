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
  nextEnd,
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
import { ChevronUp, PanelRightClose, PanelRightOpen, SlidersHorizontal, X } from "lucide-react";
import { useCalls } from "@/components/calls/CallProvider";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { dayItem, readIslandDay } from "@/lib/island-day";
import { CONTROL_CENTER, ISLAND_CHANGED, isIslandAlways } from "@/lib/island-events";
import { getWorkingModes, subscribeWorkingModes } from "@/lib/mira-modes";
import { IslandClock, IslandItems, IslandSign, IslandStarts } from "./IslandParts";
import { lazyPart, whenQuiet } from "./lazy-part";
import "./island.css";

const ControlCenter = lazyPart(() => import("./ControlCenter").then((part) => part.ControlCenter), {
  when: ({ open }) => open,
});

const IslandDay = lazyPart(() => import("./IslandDay").then((part) => part.IslandDay), {
  fallback: () => <div className="alo-day-numbers" aria-hidden="true" />,
});

const TOLD_TIME = 3_600;
const ENDED_TIME = 9_000;
const FIRST_SPOT = 72;
/** As high as the capsule in `island.css`: opened, the card grows out of exactly this place. */
const CAPSULE = 44;

/** What goes on, looked up again whenever it can have changed. */
function useRunning(userId: string, pathname: string, stay: boolean) {
  const modes = useSyncExternalStore(subscribeWorkingModes, getWorkingModes, getWorkingModes);
  const [items, setItems] = useState<IslandItem[]>([]);
  const [ended, setEnded] = useState<IslandItem | null>(null);
  const [day, setDay] = useState<IslandItem | null>(null);
  const [ownerEpoch] = useState(getAloOwnerEpoch);
  const last = useRef<{ userId: string; items: IslandItem[] }>({ userId, items: [] });
  useEffect(() => {
    if (!ended || stay) return;
    const timer = window.setTimeout(() => setEnded(null), ENDED_TIME);
    return () => window.clearTimeout(timer);
  }, [ended, stay]);
  useEffect(() => {
    let end: number | undefined;
    const look = (event?: Event | "end") => {
      // Only the end of a time is worth a look at a page nobody sees.
      if (document.hidden && event !== "end") return;
      const next = readRunning(userId, modes);
      const over =
        last.current.userId === userId ? justEnded(last.current.items, next, Date.now()) : null;
      if (last.current.userId !== userId) setEnded(null);
      const rings = next.some(
        ({ id, over: done }) =>
          done && last.current.items.some((item) => item.id === id && item.clock),
      );
      last.current = { userId, items: next };
      if (rings) ring();
      window.clearTimeout(end);
      const at = nextEnd(next, Date.now());
      if (at)
        end = window.setTimeout(() => look("end"), Math.min(at - Date.now() + 40, 86_400_000));
      if (over) {
        feedbackSuccess();
        setEnded(over);
      }
      setItems((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
      const quiet = isIslandAlways(userId, ownerEpoch) ? dayItem(readIslandDay(userId)) : null;
      setDay((before) => (before?.detail === quiet?.detail ? before : quiet));
    };
    look();
    // A timer started in one of the tools does not announce itself.
    const timer = window.setInterval(() => look(), 2_000);
    window.addEventListener(ALO_LISTS_EVENT, look);
    window.addEventListener("storage", look);
    window.addEventListener(ISLAND_CHANGED, look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(end);
      window.removeEventListener(ALO_LISTS_EVENT, look);
      window.removeEventListener("storage", look);
      window.removeEventListener(ISLAND_CHANGED, look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [userId, pathname, modes, ownerEpoch]);
  return { items, ended, day };
}

/** Three times, and never louder or longer than any other sound of Alo. */
function ring() {
  for (const wait of [0, 900, 1_800]) window.setTimeout(feedbackSuccess, wait);
}

/** Whoever reads on needs the page. Back at the top, or on the way there, it is whole again. */
function useReading(pathname: string) {
  const [reading, setReading] = useState(false);
  useEffect(() => {
    setReading(false);
    const tops = new WeakMap<EventTarget, number>();
    // A page that puts itself in place is not somebody who reads.
    let moved = -Infinity;
    const touch = () => (moved = performance.now());
    const look = ({ target }: Event) => {
      const box = target instanceof Document ? target.scrollingElement : (target as Element | null);
      if (!box || box.scrollHeight - box.clientHeight < 80 || box.clientHeight < 240) return;
      const top = box.scrollTop;
      const before = tops.get(box) ?? 0;
      if (Math.abs(top - before) < 12 && top > 8) return;
      tops.set(box, top);
      if (top <= 60 || top < before) setReading(false);
      else if (performance.now() - moved < 700) setReading(true);
    };
    document.addEventListener("scroll", look, { capture: true, passive: true });
    const ways = ["wheel", "touchmove", "keydown"] as const;
    for (const way of ways) document.addEventListener(way, touch, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", look, { capture: true });
      for (const way of ways) document.removeEventListener(way, touch, { capture: true });
    };
  }, [pathname]);
  return reading;
}

/**
 * Until somebody chooses a place, it stands where it hides no small button: the first free spot
 * below the head of the page.
 */
function useFreeSpot(on: boolean, pathname: string) {
  const [spot, setSpot] = useState(FIRST_SPOT);
  useEffect(() => {
    if (!on) return;
    const look = () => {
      const from = window.innerWidth - 112;
      const taken = [...document.querySelectorAll("main :is(button, a, input, select, summary)")]
        .map((element) => element.getBoundingClientRect())
        .filter(
          ({ right, width, height }) =>
            right > from && width > 0 && height > 0 && width < window.innerWidth * 0.5,
        );
      const free = (top: number) =>
        taken.every((box) => box.bottom < top + 6 || box.top > top + CAPSULE + 12);
      let next = FIRST_SPOT;
      while (next < window.innerHeight * 0.6 && !free(next)) next += 8;
      setSpot(free(next) ? next : FIRST_SPOT);
    };
    // Pages bring their content a little later.
    const timers = [120, 900].map((wait) => window.setTimeout(look, wait));
    window.addEventListener("resize", look);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener("resize", look);
    };
  }, [on, pathname]);
  return spot;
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
  const now = items.map(({ id, kind, detail, over }) => [
    id,
    kind === "talk" ? "" : over ? `${detail}, um` : detail,
  ]);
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
  const [panel, setPanel] = useState(false);
  const { items: running, ended, day } = useRunning(userId, pathname, panel);
  const { inCall, minimizedCall, restoreActiveCall } = useCalls();
  const voice = useSyncExternalStore(subscribeMiraVoice, getMiraVoice, getMiraVoice);
  const live = minimizedCallItem(minimizedCall) ?? miraVoiceItem(voice);
  const items: IslandItem[] = live ? [live, ...running] : running;
  const [open, setOpen] = useState(false);
  const [aside, setAside] = useState(false);
  // Taken out while reading, it stays out on this page.
  const [seen, setSeen] = useState<string | null>(null);
  const reading = useReading(pathname);
  const [place, move] = useIslandPlace();
  const edge = useRef<HTMLElement>(null);
  const timer = useRef<number | undefined>(undefined);
  // The end of a long press or of a push is not a tap.
  const held = useRef(false);
  const push = useRef<{
    x: number;
    y: number;
    from: number;
    room: number;
    at: number;
    way: "up" | "side" | null;
    pull: number;
  } | null>(null);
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
    else if ("here" in way) setPanel(true);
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
    const [x, y] = [event.clientX - now.x, event.clientY - now.y];
    if (!now.way) {
      if (Math.max(Math.abs(x), Math.abs(y)) < 7) return;
      now.way = Math.abs(x) > Math.abs(y) ? "side" : "up";
      held.current = true;
      window.clearTimeout(timer.current);
      event.currentTarget.setPointerCapture(event.pointerId);
      edge.current!.dataset.held = "";
      if (now.way === "up") setPanel(false);
    }
    if (now.way === "up") {
      now.at = now.from + y / now.room;
      move(now.at, false);
    } else {
      // It follows the finger, but only gives way a little to the left.
      now.pull = x;
      edge.current!.style.setProperty("--island-pull", `${x > 0 ? x : x / 4}px`);
    }
  };
  const drop = () => {
    window.clearTimeout(timer.current);
    const now = push.current;
    push.current = null;
    if (edge.current) {
      delete edge.current.dataset.held;
      edge.current.style.removeProperty("--island-pull");
    }
    // Not what was drawn last: that can be a finger's width behind.
    if (now?.way === "up") move(now.at, true);
    else if (now?.way === "side" && Math.abs(now.pull) > 16) {
      feedbackTap();
      if (now.pull > 0) lay(true);
      else if (small) lay(false);
      else if (lead === live) go(lead);
      else setPanel(true);
    }
  };
  /** Laid aside, only a narrow grip is left at the edge. */
  const lay = (away: boolean) => {
    setPanel(false);
    setAside(away);
    setSeen(away ? null : pathname);
  };
  // On the page itself one sees it anyway.
  const all = ended && !items.some(({ id }) => id === ended.id) ? [...items, ended] : items;
  const news = all.filter((item) => !isIslandItemOnPage(item, pathname));
  const told = useNews(news);
  // Only where nothing else is shown, and it never announces itself.
  const shown = day && !news.length ? [day] : news;
  const lead =
    shown.find(({ over }) => over) ??
    shown.find(({ id }) => id === told || id === ended?.id) ??
    shown[0];
  const wide = Boolean(lead) && !panel && (told === lead.id || ended?.id === lead.id);
  const more = shown.length - 1;
  // What goes on beside it splits off as a small drop of its own.
  const second = shown.find((item) => item !== lead);
  const name = lead?.kind === "day" ? "Dein Tag" : "Läuft gerade";
  // With an open microphone it always stays in full view.
  const small = !live && !wide && !panel && (aside || (reading && seen !== pathname));
  const there = Boolean(lead);
  // Already here when somebody opens the island.
  useEffect(() => (there ? whenQuiet(() => void IslandDay.preload()) : undefined), [there]);
  const spot = useFreeSpot(Boolean(lead) && place === null, pathname);
  return (
    <>
      {lead && (
        <aside
          ref={edge}
          className="alo-island"
          aria-label={name}
          data-moved={place === null ? undefined : ""}
          data-small={small || undefined}
          style={
            { "--island-top": `${spot}px`, "--island-at": place ?? undefined } as CSSProperties
          }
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
                  aria-keyshortcuts="Shift+F10 ArrowUp ArrowDown ArrowLeft ArrowRight"
                  onPointerDown={(event) => {
                    held.current = false;
                    if (event.button !== 0) return;
                    const now = stand(event.currentTarget);
                    push.current = {
                      ...now,
                      at: now.from,
                      x: event.clientX,
                      y: event.clientY,
                      way: null,
                      pull: 0,
                    };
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
                    if (!push.current?.way) window.clearTimeout(timer.current);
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
                    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                      event.preventDefault();
                      lay(event.key === "ArrowRight");
                    }
                  }}
                  onClick={(event) => {
                    if (held.current && event.detail) {
                      held.current = false;
                      event.preventDefault();
                    } else if (lead === live || (lead === ended && lead.kind !== "focus")) {
                      event.preventDefault();
                      go(lead);
                    } else feedbackTap();
                  }}
                >
                  <span className="alo-island-lead" key={`sign ${lead.id}`}>
                    <IslandSign item={lead} />
                  </span>
                  <span className="alo-island-words" aria-hidden="true">
                    <span key={lead.id + lead.detail}>
                      <strong>{lead.label}</strong>
                      <small>{lead.detail}</small>
                    </span>
                  </span>
                  {lead.clock && (
                    <span className="alo-island-time" key={`time ${lead.id}`}>
                      <IslandClock {...lead.clock} />
                    </span>
                  )}
                  <span className="sr-only">
                    {lead.label}, {lead.detail}
                    {more > 0 && `, ${more} weitere`}
                  </span>
                  {second && (
                    <b aria-hidden="true" data-kind={second.kind} key={second.id}>
                      <IslandSign item={second} />
                      {more > 1 && <small>{more}</small>}
                    </b>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="alo-island-panel"
                align="end"
                side="bottom"
                sideOffset={-CAPSULE}
                aria-label={name}
              >
                {news.length > 0 && <IslandItems items={news} userId={userId} go={go} />}
                <IslandDay userId={userId} go={go} hide={news} waiting />
                <IslandStarts items={items} userId={userId} />
                <div className="alo-island-foot">
                  <button type="button" onClick={hold}>
                    <SlidersHorizontal aria-hidden="true" />
                    Kontrollzentrum
                  </button>
                  {!live && (
                    <button
                      type="button"
                      aria-label={aside ? "Wieder zeigen" : "Zur Seite"}
                      title={aside ? "Wieder zeigen" : "Zur Seite"}
                      onClick={() => lay(!aside)}
                    >
                      {aside ? (
                        <PanelRightOpen aria-hidden="true" />
                      ) : (
                        <PanelRightClose aria-hidden="true" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Insel schließen"
                    title="Insel schließen"
                    onClick={() => setPanel(false)}
                  >
                    <ChevronUp aria-hidden="true" />
                  </button>
                </div>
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
