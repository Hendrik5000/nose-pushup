import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { readActivitySummary, type ActivitySummaryPeriod } from "@/lib/friend-activity-consent";
import { BUTTON, FIELD } from "./parts";

import { activityConsentApi, useFriendActivityReady } from "./useFriendActivityReady";

/** A local snapshot on explicit request, not a stored or automatically collected profile. */
export function FriendActivitySummary({ friendId }: { friendId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const ownerId = getAloOwner();
  const ready = useFriendActivityReady(ownerId, epoch);
  if (!ownerId || ownerId === friendId || !ready) return null;
  return (
    <AccountFriendActivitySummary
      key={ownerId + ":" + epoch + ":" + friendId}
      ownerId={ownerId}
      epoch={epoch}
      friendId={friendId}
    />
  );
}
function AccountFriendActivitySummary({
  ownerId,
  epoch,
  friendId,
}: {
  ownerId: string;
  epoch: number;
  friendId: string;
}) {
  const [days, setDays] = useState<ActivitySummaryPeriod>(7);
  const [result, setResult] = useState<
    { state: "idle" | "loading" | "failed" } | { state: "loaded"; sessions: number | null }
  >({ state: "idle" });
  const sequence = useRef(0);
  const timeout = useRef<number | null>(null);
  const forget = useCallback(() => {
    sequence.current++;
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = null;
    setResult({ state: "idle" });
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState !== "visible") forget();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", forget);
    return () => {
      sequence.current++;
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", forget);
    };
  }, [forget]);
  const load = async () => {
    forget();
    const generation = sequence.current;
    const valid = () =>
      sequence.current === generation && getAloOwner() === ownerId && getAloOwnerEpoch() === epoch;
    setResult({ state: "loading" });
    try {
      const row = await readActivitySummary(activityConsentApi, { ownerId, epoch }, days, friendId);
      if (!valid()) return;
      setResult({ state: "loaded", sessions: row?.sessions ?? null });
      timeout.current = window.setTimeout(forget, 30_000);
    } catch {
      if (valid()) setResult({ state: "failed" });
    }
  };
  return (
    <div className="space-y-2" aria-label="Freigegebene Trainingseinheiten">
      <p className="text-xs text-muted-foreground">
        Nur vom Kontakt zusätzlich freigegebene Trainingseinheiten. Kein XP- oder
        Wettbewerbsvergleich. Zeitraum in UTC.
      </p>
      <label className="block text-xs">
        Zeitraum
        <select
          className={FIELD}
          value={days}
          onChange={(event) => {
            forget();
            const selected = Number(event.target.value);
            if (selected === 1 || selected === 7 || selected === 30) setDays(selected);
          }}
        >
          <option value={1}>Heute</option>
          <option value={7}>7 Tage</option>
          <option value={30}>30 Tage</option>
        </select>
      </label>
      <button
        type="button"
        className={BUTTON}
        disabled={result.state === "loading"}
        onClick={() => void load()}
      >
        {result.state === "loading" ? "Wird geprüft …" : "Freigegebene Einheiten ansehen"}
      </button>
      {result.state === "failed" && (
        <p role="status">Die Freigabe konnte nicht bestätigt werden.</p>
      )}
      {result.state === "loaded" && (
        <div role="status">
          {result.sessions === null ? (
            <p>Keine freigegebenen Einheiten in diesem Zeitraum verfügbar.</p>
          ) : (
            <p className="text-base font-semibold">
              {result.sessions.toLocaleString("de-DE")} freigegebene{" "}
              {result.sessions === 1 ? "Einheit" : "Einheiten"}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Momentaufnahme, wird nach 30 Sekunden ausgeblendet.
          </p>
        </div>
      )}
    </div>
  );
}
