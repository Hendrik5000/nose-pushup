import { LoadPlace } from "@/components/alo/LoadProblem";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";

export const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
export const STRONG_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-foreground px-3 text-sm font-medium text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
export const FIELD =
  "min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base";

const text = (error: unknown) =>
  error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es noch einmal.";

/** Loads, changes and reloads one area. `load` has to keep its identity between renders. */
export function useSocial<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++request.current;
    try {
      const next = await load();
      if (mine !== request.current) return;
      setData(next);
      setFailed(false);
    } catch {
      if (mine === request.current) setFailed(true);
    }
  }, [load]);
  useEffect(() => {
    void reload();
    return () => {
      request.current += 1;
    };
  }, [reload]);
  const act = async (work: () => Promise<unknown>, done = "") => {
    if (busy) return false;
    setBusy(true);
    setStatus("");
    try {
      await work();
      setStatus(done);
      await reload();
      return true;
    } catch (error) {
      setStatus(text(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { data, failed, status, busy, reload, act };
}

export function SocialState({
  failed,
  empty,
  onRetry,
}: {
  failed: boolean;
  empty?: string;
  onRetry: () => void;
}) {
  if (failed)
    return (
      <p role="alert" className="text-sm">
        Konnte nicht geladen werden.{" "}
        <button type="button" className={BUTTON} onClick={onRetry}>
          Erneut versuchen
        </button>
      </p>
    );
  return <p className="text-sm text-muted-foreground">{empty ?? "Wird geladen …"}</p>;
}

/** Asks once more before something that cannot simply be taken back. */
export function ConfirmButton({
  label,
  question,
  confirm,
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  confirm: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button type="button" className={BUTTON} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <span className="block w-full space-y-2 rounded-xl bg-secondary/60 p-3" role="group">
      <span className="block text-sm">{question}</span>
      <span className="flex flex-wrap gap-2">
        <button
          type="button"
          className={STRONG_BUTTON}
          disabled={disabled}
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          {confirm}
        </button>
        <button type="button" className={BUTTON} onClick={() => setAsking(false)}>
          Abbrechen
        </button>
      </span>
    </span>
  );
}

export function useFriends(userId: string) {
  const [friends, setFriends] = useState<FriendEntry[] | null>(null);
  useEffect(() => {
    let active = true;
    loadFriendEntries(userId)
      .then((list) => active && setFriends(list))
      .catch(() => active && setFriends([]));
    return () => {
      active = false;
    };
  }, [userId]);
  return friends;
}

export function FriendChecks({
  userId,
  legend,
  chosen,
  onChange,
}: {
  userId: string;
  legend: string;
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const friends = useFriends(userId);
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      {friends === null && <LoadPlace count={2}>Freunde werden geladen …</LoadPlace>}
      {friends?.length === 0 && (
        <p className="text-sm text-muted-foreground">Füge zuerst einen Freund hinzu.</p>
      )}
      {friends?.map((friend) => (
        <label key={friend.id} className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={chosen.includes(friend.id)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...chosen, friend.id]
                  : chosen.filter((id) => id !== friend.id),
              )
            }
          />
          {friend.displayName}
        </label>
      ))}
    </fieldset>
  );
}

/** One friend and a button, for invitations into something that already exists. */
export function FriendPick({
  userId,
  label,
  action,
  without = [],
  disabled,
  onPick,
}: {
  userId: string;
  label: string;
  action: string;
  without?: readonly string[];
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const friends = useFriends(userId)?.filter((friend) => !without.includes(friend.id));
  const [picked, setPicked] = useState("");
  if (!friends) return null;
  if (!friends.length)
    return <p className="text-sm text-muted-foreground">Kein weiterer Freund zum Hinzufügen.</p>;
  const id = friends.some((friend) => friend.id === picked) ? picked : friends[0].id;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm">
        {label}
        <select className={FIELD} value={id} onChange={(event) => setPicked(event.target.value)}>
          {friends.map((friend) => (
            <option key={friend.id} value={friend.id}>
              {friend.displayName}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className={BUTTON} disabled={disabled} onClick={() => onPick(id)}>
        {action}
      </button>
    </div>
  );
}
