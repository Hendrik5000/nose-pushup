import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  dashboardLayoutStorageKey,
  loadLayoutResult,
  saveLayout,
  type LayoutItem,
} from "@/lib/dashboard-layout";
import {
  createWidgetPage,
  archiveWidgetPage,
  readWidgetPages,
  updateWidgetPages,
  defaultWidgetPages,
  homeWidgetScope,
  HOME_WIDGET_DEFAULT_PAGE,
  type HomeWidgetPages as Pages,
} from "@/lib/home-widget-pages";

export function HomeWidgetPages({
  userId,
  children,
  defaultLayout,
}: {
  userId: string;
  defaultLayout: readonly LayoutItem[];
  children: (scope: string) => ReactNode;
}) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== userId) return null;
  return (
    <AccountWidgetPages
      key={userId + ":" + epoch}
      userId={userId}
      epoch={epoch}
      defaultLayout={defaultLayout}
    >
      {children}
    </AccountWidgetPages>
  );
}
function AccountWidgetPages({
  userId,
  epoch,
  children,
  defaultLayout,
}: {
  userId: string;
  epoch: number;
  defaultLayout: readonly LayoutItem[];
  children: (scope: string) => ReactNode;
}) {
  const [pages, setPages] = useState<Pages>(defaultWidgetPages);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [viewport, setViewport] = useState<"phone" | "wide">("phone");
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setViewport(query.matches ? "wide" : "phone");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    try {
      setPages(readWidgetPages(userId, epoch));
      setReady(true);
    } catch {
      setStatus("Widget-Seiten nicht lesbar; bestehende Daten bleiben unverändert.");
    }
  }, [userId, epoch]);
  const change = (action: (current: Pages) => Pages) => {
    try {
      setPages(updateWidgetPages(userId, epoch, action));
      setStatus("");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Nicht gespeichert.");
    }
  };
  const setDeviceLayouts = (enabled: boolean) => {
    if (!enabled) {
      change((current) => ({ ...current, deviceLayouts: false }));
      return;
    }
    try {
      const current = readWidgetPages(userId, epoch);
      for (const id of [HOME_WIDGET_DEFAULT_PAGE, ...current.pages.map((page) => page.id)]) {
        const source = loadLayoutResult(homeWidgetScope(userId, id), defaultLayout);
        if (source.storageReadFailed) throw Error("Eine vorhandene Anordnung ist nicht lesbar.");
        for (const target of ["phone", "wide"] as const) {
          const scope = homeWidgetScope(userId, id, target);
          if (
            window.localStorage.getItem(dashboardLayoutStorageKey(scope)) === null &&
            !saveLayout(source.layout, scope)
          )
            throw Error("Geräteanordnung konnte nicht gespeichert werden.");
        }
      }
      change((value) => ({ ...value, deviceLayouts: true }));
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Geräteanordnung nicht gespeichert.");
    }
  };
  const active = pages.pages.filter((page) => !page.archived);
  const archived = pages.pages.filter((page) => page.archived);
  return (
    <>
      <div className="mb-3 space-y-2" aria-label="Persönliche Widget-Seiten">
        <div className="flex flex-wrap gap-2">
          {[{ id: HOME_WIDGET_DEFAULT_PAGE, name: "Meine Übersicht" }, ...active].map((page) => (
            <button
              type="button"
              disabled={!ready}
              className={
                "min-h-11 rounded-xl px-3 text-xs " +
                (pages.selected === page.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-border")
              }
              aria-pressed={pages.selected === page.id}
              key={page.id}
              onClick={() => change((current) => ({ ...current, selected: page.id }))}
            >
              {page.name}
            </button>
          ))}
        </div>
        <details className="rounded-xl border border-border px-3 py-1">
          <summary className="min-h-11 cursor-pointer content-center text-xs font-medium">
            Widget-Seiten verwalten
          </summary>
          <p className="text-xs text-muted-foreground">
            Jede Seite hat eine eigene Widget-Anordnung. Lokal für dein Konto gespeichert.
          </p>
          <label className="flex min-h-11 items-center gap-2 text-xs">
            <input
              type="checkbox"
              disabled={!ready}
              checked={pages.deviceLayouts === true}
              onChange={(e) => setDeviceLayouts(e.target.checked)}
            />
            Getrennte Widget-Anordnung für kleine und breite Bildschirme
          </label>
          {pages.deviceLayouts && (
            <p className="text-xs text-muted-foreground">
              Aktiv: {viewport === "phone" ? "kleiner Bildschirm" : "breiter Bildschirm"}. Die
              gemeinsame Anordnung bleibt erhalten.
            </p>
          )}
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              change((current) => createWidgetPage(current, name, "p:" + crypto.randomUUID()));
              setName("");
            }}
          >
            <input
              required
              maxLength={28}
              disabled={!ready}
              aria-label="Name der Widget-Seite"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-2 text-sm"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Neue Seite"
            />
            <button
              type="submit"
              disabled={!ready || active.length >= 4 || pages.pages.length >= 10}
              className="min-h-11 rounded-xl bg-primary px-3 text-xs text-primary-foreground disabled:opacity-50"
            >
              Hinzufügen
            </button>
          </form>
          {active.map((page) => (
            <div key={page.id} className="mt-2 flex items-center justify-between gap-2">
              <span className="break-words text-xs">{page.name}</span>
              <button
                type="button"
                className="min-h-11 shrink-0 text-xs"
                onClick={() => change((current) => archiveWidgetPage(current, page.id, true))}
              >
                Archivieren
              </button>
            </div>
          ))}
          {archived.map((page) => (
            <div key={page.id} className="mt-2 flex items-center justify-between gap-2">
              <span className="break-words text-xs">{page.name} · archiviert</span>
              <button
                type="button"
                className="min-h-11 shrink-0 text-xs"
                onClick={() => change((current) => archiveWidgetPage(current, page.id, false))}
              >
                Wiederherstellen
              </button>
            </div>
          ))}
        </details>
        {status && (
          <p role="status" className="text-xs text-muted-foreground">
            {status}
          </p>
        )}
      </div>
      {children(
        homeWidgetScope(userId, pages.selected, pages.deviceLayouts ? viewport : undefined),
      )}
    </>
  );
}
