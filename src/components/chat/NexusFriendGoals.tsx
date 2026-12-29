import { useEffect, useRef, useState } from "react";
import { Target } from "lucide-react";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import type { LocalMessage } from "@/lib/local-chat";
import {
  friendGoals,
  friendGoalAccept,
  friendGoalProposal,
  localGoalDay,
} from "@/lib/nexus-friend-goals";

export function NexusFriendGoals({
  owner,
  peer,
  conversationId,
  messages,
  pending,
  complete,
  onSend,
}: {
  owner: string;
  peer: string;
  conversationId: string;
  messages: LocalMessage[];
  pending: readonly string[];
  complete: boolean;
  onSend: (content: string) => boolean;
}) {
  const [allowed, setAllowed] = useState(false);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(localGoalDay);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const epoch = getAloOwnerEpoch();
    const check = () => {
      void loadFriendEntries(owner)
        .then((entries) => {
          if (mounted.current && getAloOwnerEpoch() === epoch)
            setAllowed(entries.some((entry) => entry.id === peer));
        })
        .catch(() => {
          if (mounted.current) setAllowed(false);
        });
    };
    check();
    window.addEventListener("focus", check);
    return () => {
      mounted.current = false;
      window.removeEventListener("focus", check);
    };
  }, [owner, peer]);
  const goals = friendGoals(messages, conversationId, owner, peer, day);
  const proposal = friendGoalProposal(day, title);
  const submit = async (content: string) => {
    if (!allowed || lock.current || pending.includes(content)) return;
    lock.current = true;
    setBusy(true);
    const epoch = getAloOwnerEpoch();
    try {
      const entries = await loadFriendEntries(owner);
      if (!mounted.current || getAloOwnerEpoch() !== epoch) return;
      if (!entries.some((entry) => entry.id === peer)) {
        setAllowed(false);
        setStatus("Freundschaft nicht mehr bestätigt.");
        return;
      }
      if (onSend(content)) {
        setStatus("Im Chat zum Versand vorgemerkt. Erst bestätigte Nachrichten zählen.");
        if (content === proposal) setTitle("");
      } else setStatus("Nicht gesendet. Bitte öffne den Chat erneut.");
    } catch {
      if (mounted.current) setStatus("Freundschaft konnte nicht geprüft werden.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  if (!allowed) return null;
  return (
    <details className="alo-fold space-y-2">
      <summary>
        <Target aria-hidden="true" /> Gemeinsame Tagesziele
      </summary>
      <p className="text-xs text-muted-foreground">
        Ein freiwilliger Vorschlag im privaten Chat. Erst die ausdrückliche Antwort des Freundes
        bestätigt das Ziel. Keine XP-Vergabe.
      </p>
      <label className="block text-sm">
        Tag
        <input
          className="block w-full rounded-lg border bg-background p-2"
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </label>
      <label className="block text-sm">
        Ziel
        <input
          className="block w-full rounded-lg border bg-background p-2"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="z. B. Gemeinsam spazieren"
        />
      </label>
      <button
        type="button"
        className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
        disabled={!proposal || busy || (proposal !== null && pending.includes(proposal))}
        onClick={() => proposal && void submit(proposal)}
      >
        Im Chat vorschlagen
      </button>
      {!complete && (
        <p className="text-xs text-muted-foreground">
          Nur geladene Nachrichten; ältere Ziele können fehlen.
        </p>
      )}
      <ul className="space-y-2">
        {goals.map((goal) => {
          const accept = friendGoalAccept(goal.id);
          return (
            <li key={goal.id} className="rounded-lg border p-3 text-sm">
              <p className="break-words font-medium">{goal.title}</p>
              <p className="text-xs text-muted-foreground">
                {goal.accepted
                  ? "Von euch beiden angenommen"
                  : goal.author === owner
                    ? "Wartet auf Zustimmung"
                    : "Vorschlag deines Freundes"}
              </p>
              {!goal.accepted && goal.author === peer && accept && (
                <button
                  type="button"
                  className="mt-2 rounded-full border px-3 py-1.5"
                  disabled={busy || pending.includes(accept)}
                  onClick={() => void submit(accept)}
                >
                  Ziel annehmen
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </details>
  );
}
