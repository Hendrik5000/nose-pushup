import { useState } from "react";
import { callSocial, xpReason, type XpEntry } from "@/lib/social";
import { BUTTON, SocialState, useSocial } from "./parts";

const PAGE = 50;
const load = () => callSocial<XpEntry[]>("my_xp_history");

export function XpHistory() {
  const { data, failed, reload } = useSocial<XpEntry[]>(load);
  const [older, setOlder] = useState<XpEntry[]>([]);
  const [state, setState] = useState<"" | "busy" | "end" | "failed">("");
  if (!data?.length)
    return (
      <SocialState
        failed={failed}
        empty={data ? "Noch keine XP." : undefined}
        onRetry={() => void reload()}
      />
    );
  const entries = [...data, ...older];
  const more = async () => {
    setState("busy");
    try {
      const page = await callSocial<XpEntry[]>("my_xp_history", { p_before: entries.at(-1)?.id });
      setOlder([...older, ...page]);
      setState(page.length < PAGE ? "end" : "");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border">
        {entries.map((entry) => (
          <li key={entry.id} className="flex justify-between gap-3 py-2 text-sm">
            <span className="min-w-0">
              {xpReason(entry.reason)}
              <small className="block text-muted-foreground">
                {new Date(entry.created_at).toLocaleString("de-DE", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </small>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {entry.amount > 0 && entry.reason !== "opening" ? "+" : ""}
              {entry.amount.toLocaleString("de-DE")} XP
              <small className="block text-muted-foreground">
                Stand {entry.balance.toLocaleString("de-DE")}
              </small>
            </span>
          </li>
        ))}
      </ul>
      {data.length === PAGE && state !== "end" && (
        <button
          type="button"
          className={BUTTON}
          disabled={state === "busy"}
          onClick={() => void more()}
        >
          {state === "failed" ? "Nicht geladen. Erneut versuchen" : "Ältere anzeigen"}
        </button>
      )}
    </div>
  );
}
