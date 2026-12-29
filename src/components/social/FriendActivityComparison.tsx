import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";
import {
  disciplines,
  type Discipline,
  readActivityComparison,
  type ActivitySummaryPeriod,
} from "@/lib/friend-activity-consent";
import { BUTTON, FIELD } from "./parts";

import { activityConsentApi, useFriendActivityVersion } from "./useFriendActivityReady";

export function FriendActivityComparison({ owner }: { owner: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const ready = useFriendActivityVersion(owner, epoch);
  if (getAloOwner() !== owner || !ready) return null;
  return (
    <AccountComparison
      key={owner + ":" + epoch + ":" + ready}
      filtered={ready === 2}
      owner={owner}
      epoch={epoch}
    />
  );
}

type Rows = Awaited<ReturnType<typeof readActivityComparison>>;
function AccountComparison({
  owner,
  epoch,
  filtered,
}: {
  owner: string;
  epoch: number;
  filtered: boolean;
}) {
  const [discipline, setDiscipline] = useState<Discipline>();
  const [days, setDays] = useState<ActivitySummaryPeriod>(7);
  const [rows, setRows] = useState<Rows | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "failed">("idle");
  const generation = useRef(0);
  const timeout = useRef<number | null>(null);
  const clear = useCallback(() => {
    generation.current++;
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = null;
    setRows(null);
    setStatus("idle");
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState !== "visible") clear();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", clear);
    return () => {
      generation.current++;
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", clear);
    };
  }, [clear]);
  const load = async () => {
    clear();
    const request = generation.current;
    const valid = () =>
      request === generation.current && getAloOwner() === owner && getAloOwnerEpoch() === epoch;
    setStatus("loading");
    try {
      const session = await activityConsentApi.authenticatedUser();
      if (!valid() || session?.id !== owner || session.is_anonymous) throw Error();
      const friends = await loadFriendEntries(owner);
      if (!valid()) return;
      const next = await readActivityComparison(
        activityConsentApi,
        { ownerId: owner, epoch },
        days,
        friends,
        discipline,
      );
      if (!valid()) return;
      setRows(next);
      setStatus("loaded");
      timeout.current = window.setTimeout(clear, 30_000);
    } catch {
      if (valid()) setStatus("failed");
    }
  };
  return (
    <details
      className="my-3"
      onToggle={(event) => {
        if (!event.currentTarget.open) clear();
      }}
    >
      <summary className="min-h-11 cursor-pointer content-center font-medium text-sm">
        Freigegebene Trainingseinheiten vergleichen
      </summary>
      <p className="text-xs text-muted-foreground">
        Nur zusätzlich freigegebene Einheiten, je Person. Keine vollständige Trainingsstatistik,
        keine XP, kein Wettbewerb. Fehlende Freigaben werden nicht als null Einheiten bewertet.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        {filtered && (
          <label className="flex-1 text-xs min-w-32">
            Disziplin
            <select
              className={FIELD}
              value={discipline ?? ""}
              onChange={(event) => {
                clear();
                setDiscipline(event.target.value ? (event.target.value as Discipline) : undefined);
              }}
            >
              <option value="">Alle Disziplinen</option>
              {Object.entries(disciplines).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex-1 text-xs min-w-32">
          Vergleichszeitraum (UTC)
          <select
            className={FIELD}
            value={days}
            onChange={(event) => {
              clear();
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
          disabled={status === "loading"}
          onClick={() => void load()}
        >
          {status === "loading" ? "Wird geprüft …" : "Vergleich laden"}
        </button>
      </div>
      {status === "failed" && (
        <p role="status" className="mt-2 text-sm">
          Freigaben nicht vollständig bestätigt.
        </p>
      )}
      {status === "loaded" && rows && (
        <div className="mt-2" role="status">
          {rows.length ? (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.userId} className="flex justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 break-words">{row.displayName}</span>
                  <strong>{row.sessions.toLocaleString("de-DE")}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Keine freigegebenen Einheiten verfügbar.</p>
          )}
          <p className="text-xs text-muted-foreground">
            Momentaufnahme, wird nach 30 Sekunden ausgeblendet.
          </p>
        </div>
      )}
    </details>
  );
}
