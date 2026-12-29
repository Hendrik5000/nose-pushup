import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { FriendActivitySummary } from "@/components/social/FriendActivitySummary";
import { LoadPlace, LoadProblem } from "@/components/alo/LoadProblem";
import { supabase } from "@/integrations/supabase/client";
import { loadCloudDms } from "@/lib/nexus-cloud";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { INTEREST_PREFIX, sharedInterests } from "@/lib/shared-interests";
import { anniversary } from "@/lib/shared-period";
import type { LocalMessage } from "@/lib/local-chat";

type Shared = { interests: string[] };

/** Only interests the peer deliberately sent in this accepted friend's direct chat.
 * Legacy daily_stats visibility defaulted to true; it cannot establish consent
 * to aggregate activity in this new surface.
 */
async function loadShared(friendId: string): Promise<Shared> {
  const dms = await loadCloudDms();
  const chat = dms.find((dm) => dm.other_id === friendId && dm.is_friend);
  if (!chat) return { interests: [] };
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
  return { interests: sharedInterests(messages, chat.id, friendId) };
}

/** Opened on demand, so a long list of friends does not load everyone's values. */
export function FriendProfile({ friend }: { friend: FriendEntry }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const ownerId = getAloOwner();
  if (!ownerId) return null;
  return <AccountFriendProfile key={ownerId + ":" + epoch + ":" + friend.id} friend={friend} />;
}

function AccountFriendProfile({ friend }: { friend: FriendEntry }) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shared, setShared] = useState<Shared | "failed" | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setShared(null);
    loadShared(friend.id)
      .then((value) => current && setShared(value))
      .catch(() => current && setShared("failed"));
    return () => {
      current = false;
    };
  }, [open, attempt, friend.id]);
  const years = anniversary(friend.acceptedOn);
  return (
    <details
      className="friend-profile mt-2 text-xs"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary aria-label={`Freundesprofil von ${friend.displayName}`}>
        <span>Freundesprofil</span>
      </summary>
      <p>
        {friend.xp.toLocaleString("de-DE")} XP · {friend.battleWins} Battle-Siege · {friend.streak}{" "}
        Tage Serie
      </p>
      {years && (
        <p>
          Heute seit {years} {years === 1 ? "Jahr" : "Jahren"} befreundet!
        </p>
      )}
      {shared === null && <LoadPlace count={1}>Geteilte Interessen werden geladen …</LoadPlace>}
      {shared === "failed" && (
        <LoadProblem onRetry={() => setAttempt((value) => value + 1)}>
          Geteilte Interessen konnten nicht geladen werden.
        </LoadProblem>
      )}
      {shared && shared !== "failed" && (
        <dl className="mt-2 grid gap-2">
          <div>
            <dt className="font-semibold">Aktivität</dt>
            <dd>
              Die persönliche Trainingsübersicht benötigt eine ausdrückliche Freigabe.
              {open && <FriendActivitySummary friendId={friend.id} />}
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
