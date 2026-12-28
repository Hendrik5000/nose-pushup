import { useEffect, useState } from "react";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { loadCloudDms } from "@/lib/nexus-cloud";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { friendWeek, INTEREST_PREFIX, sharedInterests } from "@/lib/shared-interests";
import { anniversary, type Activity } from "@/lib/shared-period";
import { localDateKey } from "@/lib/training-dates";
import type { LocalMessage } from "@/lib/local-chat";

type Shared = { days: Activity[]; interests: string[] };

/** Daily values the friend shares, and interests they wrote to this account themselves. */
async function loadShared(friendId: string, from: string): Promise<Shared> {
  const [days, dms] = await Promise.all([
    supabase
      .from("daily_stats")
      .select("user_id, day, total_reps, sessions")
      .eq("user_id", friendId)
      .gte("day", from),
    loadCloudDms(),
  ]);
  if (days.error) throw days.error;
  const chat = dms.find((dm) => dm.other_id === friendId);
  if (!chat) return { days: days.data, interests: [] };
  const { data, error } = await supabase
    .from("messages" as never)
    .select("user_id, room_id, conversation_id, content")
    .eq("conversation_id" as never, chat.id as never)
    .eq("user_id" as never, friendId as never)
    .like("content" as never, `${INTEREST_PREFIX}%` as never)
    .order("created_at" as never, { ascending: false })
    .limit(1);
  if (error) throw error;
  const messages = data as unknown as LocalMessage[];
  return { days: days.data, interests: sharedInterests(messages, chat.id, friendId) };
}

/** Opened on demand, so a long list of friends does not load everyone's values. */
export function FriendProfile({ friend }: { friend: FriendEntry }) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shared, setShared] = useState<Shared | "failed" | null>(null);
  const start = new Date();
  start.setDate(start.getDate() - 6);
  const from = localDateKey(start);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setShared(null);
    loadShared(friend.id, from)
      .then((value) => current && setShared(value))
      .catch(() => current && setShared("failed"));
    return () => {
      current = false;
    };
  }, [open, attempt, friend.id, from]);
  const years = anniversary(friend.acceptedOn);
  const week = shared && shared !== "failed" ? friendWeek(shared.days, friend.id, from) : null;
  return (
    <details className="mt-2 text-xs" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center">Freundesprofil</summary>
      <p>
        {friend.xp.toLocaleString("de-DE")} XP · {friend.battleWins} Battle-Siege · {friend.streak}{" "}
        Tage Serie
      </p>
      {years && (
        <p>
          Heute seit {years} {years === 1 ? "Jahr" : "Jahren"} befreundet!
        </p>
      )}
      {shared === null && <LoadPlace count={1}>Geteilte Aktivitäten werden geladen …</LoadPlace>}
      {shared === "failed" && (
        <LoadProblem onRetry={() => setAttempt((value) => value + 1)}>
          Geteilte Aktivitäten konnten nicht geladen werden.
        </LoadProblem>
      )}
      {week && shared && shared !== "failed" && (
        <dl className="mt-2 grid gap-2">
          <div>
            <dt className="font-semibold">Aktivität · letzte 7 Tage</dt>
            <dd>
              {week.days
                ? `${week.sessions.toLocaleString("de-DE")} ${week.sessions === 1 ? "Einheit" : "Einheiten"} · ${week.reps.toLocaleString("de-DE")} Wiederholungen an ${week.days} ${week.days === 1 ? "Tag" : "Tagen"}`
                : "Keine geteilten Werte in diesem Zeitraum."}
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Interessen</dt>
            <dd>
              {shared.interests.length
                ? shared.interests.join(", ")
                : `${friend.displayName} hat dir noch keine Interessen geschickt.`}
            </dd>
          </div>
        </dl>
      )}
    </details>
  );
}
