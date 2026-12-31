import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  dashboardLayoutStorageKey,
  loadLayoutResult,
  saveLayout,
  type LayoutItem,
} from "@/lib/dashboard-layout";
import {
  createWidgetPage,
  createWidgetSpace,
  archiveWidgetPage,
  readWidgetPages,
  updateWidgetPages,
  defaultWidgetPages,
  homeWidgetScope,
  HOME_WIDGET_DEFAULT_PAGE,
  HOME_WIDGET_PAGES_EVENT,
  type HomeWidgetPages as Pages,
} from "@/lib/home-widget-pages";
import {
  HOME_SPACE_TEMPLATES,
  homeSpacePageId,
  linkedHomeSpacePage,
  type HomeSpaceId,
} from "@/lib/home-spaces";

/** The grid starts over for every page; whether it is being arranged is remembered here. */
export type WidgetPageEditing = {
  initialEditing: boolean;
  onEditingChange: (editing: boolean) => void;
  editPanel: ReactNode;
};

export function HomeWidgetPages({
  userId,
  children,
  defaultLayout,
}: {
  userId: string;
  defaultLayout: readonly LayoutItem[];
  children: (scope: string, edit: WidgetPageEditing) => ReactNode;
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
  children: (scope: string, edit: WidgetPageEditing) => ReactNode;
}) {
  const supportedIds = defaultLayout.map((widget) => widget.id);
  const [pages, setPages] = useState<Pages>(defaultWidgetPages);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(false);
  /** Switching the arrangement replaces the grid and this panel; the switch keeps the focus. */
  const refocus = useRef(false);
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
    const refresh = () => {
      try {
        setPages(readWidgetPages(userId, epoch));
        setReady(true);
      } catch {
        setReady(false);
        setStatus("Widget-Seiten nicht lesbar; bestehende Daten bleiben unverändert.");
      }
    };
    refresh();
    window.addEventListener(HOME_WIDGET_PAGES_EVENT, refresh);
    return () => window.removeEventListener(HOME_WIDGET_PAGES_EVENT, refresh);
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
      const ids = new Set([HOME_WIDGET_DEFAULT_PAGE, ...current.pages.map((page) => page.id)]);
      // The four quick switches may already have their own shared arrangements
      // before a template is added to the personal page list.
      for (const template of HOME_SPACE_TEMPLATES) {
        const id = linkedHomeSpacePage(current, template.id)?.id ?? homeSpacePageId(template.id);
        const scope = homeWidgetScope(userId, id);
        if (window.localStorage.getItem(dashboardLayoutStorageKey(scope)) !== null) ids.add(id);
      }
      for (const id of ids) {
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
  const addSpace = (id: HomeSpaceId) => {
    try {
      setPages(createWidgetSpace(userId, epoch, id, homeSpacePageId(id), supportedIds));
      setStatus("Space erstellt. Du kannst seine Widgets jederzeit anpassen.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Space nicht gespeichert.");
    }
  };
  const active = pages.pages.filter((page) => !page.archived);
  const archived = pages.pages.filter((page) => page.archived);
  const editPanel = (
    <section
      className="mb-3 rounded-2xl border border-border bg-card p-4"
      aria-label="Widget-Seiten"
    >
      <h3 className="text-sm font-semibold">Seiten</h3>
      <p className="text-xs text-muted-foreground">
        Jede Seite hat eine eigene Widget-Anordnung. Dein Konto kann diese auch auf anderen Geräten
        laden.
      </p>
      <label className="flex min-h-11 items-center gap-2 text-xs">
        <input
          type="checkbox"
          ref={(box) => {
            if (!box || !refocus.current) return;
            refocus.current = false;
            box.focus();
          }}
          disabled={!ready}
          checked={pages.deviceLayouts === true}
          onChange={(e) => {
            refocus.current = true;
            setDeviceLayouts(e.target.checked);
          }}
        />
        Getrennte Widget-Anordnung für kleine und breite Bildschirme
      </label>
      {pages.deviceLayouts && (
        <p className="text-xs text-muted-foreground">
          Aktiv: {viewport === "phone" ? "kleiner Bildschirm" : "breiter Bildschirm"}. Die
          gemeinsame Anordnung bleibt erhalten.
        </p>
      )}
      <div className="mt-3 border-t border-border pt-3">
        <h4 className="text-sm font-semibold">Alo Spaces</h4>
        <p className="text-xs text-muted-foreground">
          Erstelle eine eigene Übersicht für eine Situation. Deine anderen Seiten bleiben erhalten.
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {HOME_SPACE_TEMPLATES.filter((template) =>
            template.layout.every((widget) => supportedIds.includes(widget.id)),
          ).map((template) => {
            const exists = pages.pages.some(
              (page) => page.name.toLowerCase() === template.name.toLowerCase(),
            );
            return (
              <button
                key={template.id}
                type="button"
                disabled={!ready || exists || active.length >= 4 || pages.pages.length >= 10}
                onClick={() => addSpace(template.id)}
                className="min-h-11 rounded-xl border border-border px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <span className="block text-xs font-semibold">{template.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {exists ? "Bereits angelegt" : template.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>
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
    </section>
  );
  return (
    <>
      {(active.length > 0 || status) && (
        <div className="mb-3 space-y-2" aria-label="Persönliche Widget-Seiten">
          <div className="flex flex-wrap gap-2">
            {active.length > 0 &&
              [{ id: HOME_WIDGET_DEFAULT_PAGE, name: "Meine Übersicht" }, ...active].map((page) => (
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
          {status && (
            <p role="status" className="text-xs text-muted-foreground">
              {status}
            </p>
          )}
        </div>
      )}
      {children(
        homeWidgetScope(userId, pages.selected, pages.deviceLayouts ? viewport : undefined),
        { initialEditing: editing, onEditingChange: setEditing, editPanel },
      )}
    </>
  );
}
