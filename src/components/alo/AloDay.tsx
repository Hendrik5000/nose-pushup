import { DaySummary } from "./DaySummary";
import { useEffect, useState, type ReactNode } from "react";
import { dayModes, dayView, recentApps, visibleShortcuts, type DayMode } from "@/lib/alo-day";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { useAloAppLink } from "@/hooks/useAloAppLink";

type App = { id: string; label: string; href: string; external?: boolean; adminOnly?: boolean };
export function AloDay({
  userId,
  apps,
  pathname,
  show,
  picture,
  children,
}: {
  userId: string;
  apps: readonly App[];
  pathname: string;
  show: boolean;
  picture?: (id: string) => ReactNode;
  children?: ReactNode;
}) {
  const open = useAloAppLink();
  const [mode, setMode] = useState<DayMode>("auto");
  const [hour, setHour] = useState<number>();
  const [recent, setRecent] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const key = scopedStorageKey("alo-day", userId);
  const historyKey = scopedStorageKey("alo-recent-apps", userId);
  useEffect(() => {
    if (!userId) return;
    const current = apps.find(
      (a) => !a.adminOnly && !a.external && a.href === pathname && pathname !== "/areas",
    );
    try {
      const saved = localStorage.getItem(key);
      if (saved && Object.hasOwn(dayModes, saved)) setMode(saved as DayMode);
      const ids = recentApps(localStorage.getItem(historyKey), current?.id);
      setRecent(ids);
      if (current) localStorage.setItem(historyKey, JSON.stringify(ids));
    } catch {
      setFailed(true);
    }
  }, [key, historyKey, userId, pathname, apps]);
  useEffect(() => {
    if (!show) return;
    const refresh = () => setHour(new Date().getHours());
    refresh();
    const interval = setInterval(refresh, 60000);
    return () => clearInterval(interval);
  }, [show]);
  if (!show || hour === undefined || !userId) return children;
  const view = dayView(mode, hour);
  const available = apps.filter((a) => !a.external && !a.adminOnly);
  const group = (title: string, ids: readonly string[]) => {
    const entries = visibleShortcuts(available, ids);
    return entries.length ? (
      <div className="flex flex-wrap items-center gap-2">
        <strong>{title}</strong>
        {entries.map((a) => (
          <a
            key={a.id}
            href={a.href}
            onClick={open}
            className="inline-flex min-h-11 items-center rounded-full bg-muted px-4 font-medium"
          >
            {a.label}
          </a>
        ))}
      </div>
    ) : null;
  };
  const last = visibleShortcuts(available, recent).slice(0, 4);
  return (
    <>
      {last.length > 0 && picture && (
        <section className="alo-shell-group alo-shell-last" aria-labelledby="alo-library-last">
          <h2 id="alo-library-last" className="alo-shell-group-heading">
            Zuletzt geöffnet
          </h2>
          <button
            type="button"
            aria-label="Verlauf leeren"
            onClick={() => {
              try {
                localStorage.removeItem(historyKey);
                setRecent([]);
              } catch {
                setFailed(true);
              }
            }}
          >
            Leeren
          </button>
          <div className="alo-shell-grid">
            {last.map((app) => (
              <article key={app.id} className="alo-shell-tile">
                <a href={app.href} onClick={open}>
                  {picture(app.id)}
                  <span>{app.label}</span>
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
      {children}
      <section aria-label="Mein Tag">
        <details className="alo-day-fold">
          <summary>{view.greeting || "Tagesansicht"}</summary>
          <div className="grid gap-3 text-sm">
            <label className="flex flex-wrap items-center justify-between gap-2">
              Tagesansicht
              <select
                aria-label="Tagesansicht"
                className="rounded-xl bg-muted p-2"
                value={mode}
                onChange={(event) => {
                  const next = event.target.value as DayMode;
                  setMode(next);
                  try {
                    localStorage.setItem(key, next);
                    setFailed(false);
                  } catch {
                    setFailed(true);
                  }
                }}
              >
                {Object.entries(dayModes).map(([id, item]) => (
                  <option key={id} value={id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {group(
              mode === "training"
                ? "Training"
                : mode === "evening"
                  ? "Tagesabschluss"
                  : "Für jetzt",
              view.ids,
            )}
            {(mode === "morning" || mode === "evening") && <DaySummary owner={userId} />}
            {failed && <p role="status">Lokaler Speicher nicht verfügbar.</p>}
          </div>
        </details>
      </section>
    </>
  );
}
