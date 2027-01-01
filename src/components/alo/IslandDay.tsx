import { useEffect, useState } from "react";
import { Check, ChevronRight, Flame, MessageCircle, Target } from "lucide-react";
import { toast } from "sonner";
import { useHomeDayData } from "@/hooks/useHomeDayData";
import { useNexusUnread } from "@/hooks/useNexusUnread";
import { ALO_CALENDAR_CHANGED, calendarDate } from "@/lib/alo-calendar";
import { ALO_LISTS_EVENT } from "@/lib/alo-lists";
import { subscribeDashboardTasks } from "@/lib/dashboard-workspace-tasks";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { feedbackSuccess } from "@/lib/feedback";
import { readWaiting, type IslandItem } from "@/lib/island";
import { finishTask, readIslandDay } from "@/lib/island-day";
import { ISLAND_CHANGED } from "@/lib/island-events";
import { IslandClock, IslandSign } from "./IslandParts";

type Go = (item: IslandItem) => void;

function useDay(userId: string) {
  const [day, setDay] = useState(() => readIslandDay(userId));
  useEffect(() => {
    const look = () => setDay(readIslandDay(userId));
    look();
    const events = [ALO_LISTS_EVENT, ALO_CALENDAR_CHANGED, ISLAND_CHANGED];
    events.forEach((name) => window.addEventListener(name, look));
    const stop = subscribeDashboardTasks(look);
    const timer = window.setInterval(look, 30_000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, look));
      stop();
      window.clearInterval(timer);
    };
  }, [userId]);
  return day;
}

/** Numbers of the day. What could not be read shows a dash and never a made up zero. */
function DayNumbers({ userId, go }: { userId: string; go: Go }) {
  const { ready, dailyReps, dailyGoal, streak } = useHomeDayData(userId);
  const unread = useNexusUnread(userId);
  const goal = dailyReps !== null && dailyGoal > 0 ? Math.min(1, dailyReps / dailyGoal) : null;
  const tile = (id: string, kind: IslandItem["kind"], href: string, words: [string, string]) => ({
    item: { id, kind, label: words[0], detail: words[1], go: { href } } as IslandItem,
    words,
  });
  const tiles = [
    {
      Icon: Target,
      part: goal,
      ...tile("goal", "workout", "/training", [
        dailyReps === null ? "–" : dailyGoal > 0 ? `${dailyReps}/${dailyGoal}` : `${dailyReps}`,
        "Liegestütze",
      ]),
    },
    {
      Icon: Flame,
      part: null,
      ...tile("streak", "timer", "/training", [
        ready ? String(streak) : "–",
        streak === 1 ? "Tag Serie" : "Tage Serie",
      ]),
    },
    ...(unread
      ? [
          {
            Icon: MessageCircle,
            part: null,
            ...tile("unread", "agent", "/chat", [String(unread), "ungelesen"]),
          },
        ]
      : []),
  ];
  return (
    <div className="alo-day-numbers">
      {tiles.map(({ Icon, part, item, words }) => (
        <button key={item.id} type="button" data-kind={item.kind} onClick={() => go(item)}>
          <Icon aria-hidden="true" />
          <strong>{words[0]}</strong> <small>{words[1]}</small>
          {part !== null && <i aria-hidden="true" style={{ scale: `${part} 1` }} />}
        </button>
      ))}
    </div>
  );
}

/** Today on the island. `hide` is what is already told above it. */
export function IslandDay({
  userId,
  go,
  hide,
  waiting,
}: {
  userId: string;
  go: Go;
  hide: readonly IslandItem[];
  waiting?: boolean;
}) {
  const [ownerEpoch] = useState(getAloOwnerEpoch);
  const { rows: day, events, tasks } = useDay(userId);
  const [waits] = useState(() => (waiting ? readWaiting(userId, calendarDate()) : []));
  const rows = [...day, ...waits].filter(({ id }) => !hide.some((item) => item.id === id));
  const current = getAloOwner() === userId && getAloOwnerEpoch() === ownerEpoch;
  const more = [
    ...(events > 3 ? [`${events - 3} weitere Termine`] : []),
    ...(tasks > 3 ? [`${tasks - 3} weitere Aufgaben`] : []),
  ].join(", ");
  if (!current) return null;
  return (
    <div
      className="alo-day"
      role={waiting ? "group" : undefined}
      aria-label={waiting ? "Heute" : undefined}
    >
      <DayNumbers userId={userId} go={go} />
      {rows.length > 0 && (
        <ul className="alo-day-rows">
          {rows.map((item) => (
            <li key={item.id} data-kind={item.kind}>
              <button type="button" onClick={() => go(item)}>
                <IslandSign item={{ ...item, clock: undefined }} />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </span>
                {item.clock ? (
                  <IslandClock {...item.clock} />
                ) : (
                  item.kind !== "task" && <ChevronRight aria-hidden="true" />
                )}
              </button>
              {item.kind === "task" && item.taskStamp && (
                <button
                  type="button"
                  className="alo-day-done"
                  aria-label={`${item.label} erledigt`}
                  onClick={() => {
                    try {
                      finishTask(item, userId, ownerEpoch);
                      feedbackSuccess();
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Das ging nicht.");
                    }
                  }}
                >
                  <Check aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {more && (
        <button
          type="button"
          className="alo-day-more"
          onClick={() =>
            go({ id: "day", kind: "day", label: "", detail: "", go: { workspace: "today" } })
          }
        >
          {more}
        </button>
      )}
    </div>
  );
}
