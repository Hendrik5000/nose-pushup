import { LoadPlace } from "@/components/alo/LoadProblem";
import { HomeLayoutCloudStatus } from "@/components/home/HomeLayoutCloudStatus";
import { getAloOwner } from "@/lib/alo-store";
import { isAccountDashboardScope, setDashboardDragActive } from "@/lib/account-preferences-sync";
import { LayoutBackup } from "./LayoutBackup";
import "./dashboard-cards.css";
import { SportSectionLabel } from "@/components/SportPageIntro";
import { Layers, LayoutList } from "lucide-react";
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  dashboardWidgetPositionAnnouncement,
  focusFirstDashboardWidgetChoice,
} from "@/lib/dashboard-accessibility";
import {
  loadLayoutResult,
  DASHBOARD_ACCOUNT_RESTORED,
  moveDashboardWidget,
  nextSize,
  persistLayoutIfReadable,
  resetLayout,
  resolveDashboardWidgets,
  sizeLabel,
  sizeClass,
  widgetMeta,
  WIDGET_CATALOG,
  type DashboardWidgetRender,
  type LayoutItem,
  type WidgetId,
  type WidgetSize,
} from "@/lib/dashboard-layout";

const LAYOUT_STORAGE_WARNING =
  "Änderungen gelten nur für diese Sitzung; lokales Speichern ist nicht verfügbar.";
const LAYOUT_READ_WARNING =
  "Layout nicht lesbar. Änderungen gelten nur in dieser Sitzung; Gespeichertes bleibt unverändert.";

export function DashboardGrid({
  renderWidget,
  supportedIds,
  defaultLayout,
  layoutScopeId,
  sectionNumber = "04",
  customizeTitle = "Dein Cockpit",
  initialEditing = false,
  onEditingChange,
  editPanel,
}: {
  renderWidget: (id: WidgetId, size: WidgetSize) => DashboardWidgetRender<ReactNode>;
  /** Optional: nur diese Widgets anbieten/rendern (z. B. Home-Dashboard). */
  supportedIds?: readonly WidgetId[];
  /** Optional: Bereichs-Standard für neue und ausdrücklich zurückgesetzte Layouts. */
  defaultLayout?: readonly LayoutItem[];
  layoutScopeId: string;
  sectionNumber?: string;
  customizeTitle?: string;
  initialEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Further settings of this overview, shown only while it is being arranged. */
  editPanel?: ReactNode;
}) {
  const accountOwner = getAloOwner();
  const accountScope = isAccountDashboardScope(accountOwner, layoutScopeId);
  const isSupported = (id: WidgetId) => !supportedIds || supportedIds.includes(id);
  const widgetPickerId = useId();
  const [loadedLayout, setLayout] = useState<LayoutItem[] | null>(null);
  const layout = loadedLayout ?? [];
  const [editing, setEditing] = useState(initialEditing);
  const [addOpen, setAddOpen] = useState(false);
  const isWidgetPickerOpen = editing && addOpen;
  const [dragId, setDragId] = useState<WidgetId | null>(null);
  const [storageReadFailed, setStorageReadFailed] = useState(false);
  const [storageStatus, setStorageStatus] = useState("");
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const focusEmptyStateAfterRemovalRef = useRef(false);
  const emptyStateActionRef = useRef<HTMLButtonElement>(null);
  const firstWidgetChoiceRef = useRef<HTMLButtonElement>(null);
  const addWidgetButtonRef = useRef<HTMLButtonElement>(null);
  const focusAddWidgetAfterSelectionRef = useRef(false);
  const resolvedLayout = resolveDashboardWidgets(layout, supportedIds, renderWidget);
  const hasRenderableWidgets = resolvedLayout.hasRenderableWidgets;
  const [stack, setStack] = useState<{ scope: string; id: WidgetId } | null>(null);
  const stackItems = resolvedLayout.widgets.filter((widget) =>
    resolvedLayout.visibleIds.has(widget.item.id),
  );
  const stacking = !editing && stack?.scope === layoutScopeId && stackItems.length > 1;
  const stackIndex = Math.max(
    0,
    stackItems.findIndex((widget) => widget.item.id === stack?.id),
  );
  const card = stackItems[stackIndex]?.item;
  function showCard(index: number) {
    const selected = stackItems[(index + stackItems.length) % stackItems.length];
    if (selected) setStack({ scope: layoutScopeId, id: selected.item.id });
  }

  // Server and first client render match. Never persist defaults during hydration.
  useEffect(() => {
    const result = loadLayoutResult(layoutScopeId, defaultLayout);
    setLayout(result.layout);
    setStorageReadFailed(result.storageReadFailed);
    if (result.storageReadFailed) setStorageStatus(LAYOUT_READ_WARNING);
  }, [defaultLayout, layoutScopeId]);

  useEffect(() => {
    if (!accountScope || !accountOwner) return;
    const owner = accountOwner;
    const refresh = () => {
      if (getAloOwner() !== owner) return;
      const result = loadLayoutResult(layoutScopeId, defaultLayout);
      setLayout(result.layout);
      setStorageReadFailed(result.storageReadFailed);
      setStorageStatus(result.storageReadFailed ? LAYOUT_READ_WARNING : "");
    };
    window.addEventListener(DASHBOARD_ACCOUNT_RESTORED, refresh);
    return () => window.removeEventListener(DASHBOARD_ACCOUNT_RESTORED, refresh);
  }, [accountScope, accountOwner, defaultLayout, layoutScopeId]);
  useEffect(
    () => () => {
      if (accountOwner && accountScope) setDashboardDragActive(accountOwner, layoutScopeId, false);
    },
    [accountOwner, accountScope, layoutScopeId],
  );

  useEffect(() => {
    if (!focusEmptyStateAfterRemovalRef.current || hasRenderableWidgets) return;
    focusEmptyStateAfterRemovalRef.current = false;
    emptyStateActionRef.current?.focus();
  }, [hasRenderableWidgets]);

  const persist = (next: LayoutItem[]) => {
    const result = persistLayoutIfReadable(next, storageReadFailed, layoutScopeId);
    if (result === "saved") {
      setStorageStatus("");
      return;
    }
    setStorageStatus(result === "read-failed" ? LAYOUT_READ_WARNING : LAYOUT_STORAGE_WARNING);
  };

  const commit = (next: LayoutItem[]) => {
    setLayout(next);
    persist(next);
  };

  /** A deliberate fresh start also replaces a stored layout that could not be read. */
  const replaceLayout = (next: LayoutItem[]) => {
    setLayout(next);
    const result = persistLayoutIfReadable(next, false, layoutScopeId);
    if (result === "saved") {
      setStorageReadFailed(false);
      setStorageStatus("");
    } else {
      setStorageStatus(LAYOUT_STORAGE_WARNING);
    }
  };

  const restoreDefaultLayout = () => {
    replaceLayout(resetLayout(defaultLayout));
  };

  const move = (id: WidgetId, dir: -1 | 1) => {
    const next = moveDashboardWidget(layout, id, dir, supportedIds);
    if (!next) return;
    commit(next);
    const visibleItems = next.filter((item) => isSupported(item.id));
    const position = visibleItems.findIndex((item) => item.id === id) + 1;
    if (position > 0) {
      setSortAnnouncement(
        dashboardWidgetPositionAnnouncement(widgetMeta(id).label, position, visibleItems.length),
      );
    }
  };

  const resize = (id: WidgetId) => {
    commit(layout.map((x) => (x.id === id ? { ...x, size: nextSize(x.size) } : x)));
  };

  const remove = (id: WidgetId) => {
    const next = layout.filter((x) => x.id !== id);
    if (
      hasRenderableWidgets &&
      !resolveDashboardWidgets(next, supportedIds, renderWidget).hasRenderableWidgets
    ) {
      focusEmptyStateAfterRemovalRef.current = true;
    }
    commit(next);
  };

  const add = (id: WidgetId) => {
    if (layout.some((x) => x.id === id)) return;
    const meta = widgetMeta(id);
    commit([...layout, { id, size: meta.defaultSize }]);
    focusAddWidgetAfterSelectionRef.current = true;
    setAddOpen(false);
  };

  const onDragStart = (id: WidgetId) => {
    if (accountOwner && accountScope) setDashboardDragActive(accountOwner, layoutScopeId, true);
    setDragId(id);
  };
  const onDragOver = (e: DragEvent, overId: WidgetId) => {
    e.preventDefault();
    if (!dragId || dragId === overId) return;
    const from = layout.findIndex((x) => x.id === dragId);
    const to = layout.findIndex((x) => x.id === overId);
    if (from < 0 || to < 0) return;
    const next = [...layout];
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    setLayout(next);
  };
  const onDragEnd = () => {
    if (dragId) persist(layout);
    if (accountOwner && accountScope) setDashboardDragActive(accountOwner, layoutScopeId, false);
    setDragId(null);
  };

  const missing = WIDGET_CATALOG.filter(
    (w) => isSupported(w.id) && !layout.some((l) => l.id === w.id),
  );

  useEffect(() => {
    focusFirstDashboardWidgetChoice(
      isWidgetPickerOpen && missing.length > 0,
      firstWidgetChoiceRef.current,
    );
  }, [isWidgetPickerOpen, missing.length]);

  useEffect(() => {
    if (addOpen || !focusAddWidgetAfterSelectionRef.current) return;
    focusAddWidgetAfterSelectionRef.current = false;
    addWidgetButtonRef.current?.focus();
  }, [addOpen]);

  if (loadedLayout === null) {
    return <LoadPlace shape="cards">Übersicht wird geladen…</LoadPlace>;
  }

  return (
    <div className="mt-3">
      <div className="dashboard-customize-bar mb-3 flex flex-wrap items-center gap-2">
        <SportSectionLabel number={sectionNumber}>{customizeTitle}</SportSectionLabel>
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => {
            setEditing(!editing);
            onEditingChange?.(!editing);
            setAddOpen(false);
          }}
          className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
            editing
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border border-border bg-secondary/50 text-muted-foreground hover:border-primary/40 hover:bg-secondary"
          }`}
        >
          {editing ? "Fertig" : "Übersicht anpassen"}
        </button>
        {!editing && stackItems.length > 1 && (
          <button
            type="button"
            className="dashboard-stack-button rounded-full border border-border bg-secondary/50 text-muted-foreground"
            aria-label={stacking ? "Alle Widgets anzeigen" : "Als Stapel anzeigen"}
            title={stacking ? "Alle Widgets anzeigen" : "Als Stapel anzeigen"}
            aria-pressed={stacking}
            onClick={() => (stacking ? setStack(null) : showCard(0))}
          >
            {stacking ? (
              <LayoutList size={18} aria-hidden="true" />
            ) : (
              <Layers size={18} aria-hidden="true" />
            )}
          </button>
        )}
        {editing && (
          <>
            <button
              type="button"
              ref={addWidgetButtonRef}
              aria-expanded={isWidgetPickerOpen}
              aria-controls={widgetPickerId}
              onClick={() => setAddOpen((v) => !v)}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              + Widget
            </button>
            <button
              type="button"
              onClick={() => {
                restoreDefaultLayout();
                setAddOpen(false);
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Standard
            </button>
            <LayoutBackup
              layout={layout}
              scope={layoutScopeId}
              onRestore={replaceLayout}
              onMessage={setStorageStatus}
            />
          </>
        )}
      </div>

      {editing && accountScope && accountOwner && <HomeLayoutCloudStatus owner={accountOwner} />}
      {editing && editPanel}

      {storageStatus && (
        <p
          className="mb-3 rounded-2xl border border-border bg-card/80 px-3 py-2 text-xs text-muted-foreground shadow-sm backdrop-blur-sm"
          role="status"
          aria-live="polite"
        >
          {storageStatus}
        </p>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {sortAnnouncement}
      </p>

      <div
        id={widgetPickerId}
        hidden={!isWidgetPickerOpen}
        role="region"
        aria-label="Widgets zum Dashboard hinzufügen"
        className="mb-3 rounded-2xl border border-border bg-card/80 p-3"
      >
        <div className="mb-2 text-xs text-muted-foreground">Hinzufügen</div>
        {missing.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Alle Widgets sind bereits auf der Übersicht.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {missing.map((w, index) => (
              <li key={w.id}>
                <button
                  type="button"
                  ref={index === 0 ? firstWidgetChoiceRef : undefined}
                  onClick={() => add(w.id)}
                  className="min-h-11 w-full rounded-xl border border-border bg-secondary/40 px-2 py-2 text-left text-xs transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98]"
                >
                  <span className="font-semibold text-foreground">{w.label}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">
                    {w.description}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <p className="mb-2 text-[11px] text-muted-foreground">
          Ziehen zum Sortieren · Größe tippen (Klein/Mittel/Groß) · × zum Entfernen
        </p>
      )}

      {stacking && card && (
        <div
          className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm"
          role="group"
          aria-label="Widget-Stapel"
        >
          <button type="button" className="min-h-11 px-2" onClick={() => showCard(stackIndex - 1)}>
            Zurück
          </button>
          <span role="status">
            {widgetMeta(card.id).label} · {stackIndex + 1} von {stackItems.length}
          </span>
          <button type="button" className="min-h-11 px-2" onClick={() => showCard(stackIndex + 1)}>
            Weiter
          </button>
        </div>
      )}
      <div className="dashboard-widget-grid grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {resolvedLayout.widgets.map(({ item, body }) => {
          // Hide empty slots (e.g. challenges before login id is ready) unless editing
          if (body == null && !editing) return null;
          const widgetLabel = widgetMeta(item.id).label;
          return (
            <div
              key={item.id}
              hidden={stacking && card?.id !== item.id}
              style={
                stacking
                  ? {
                      display: card?.id === item.id ? undefined : "none",
                      gridColumn: "1 / -1",
                      minWidth: 0,
                    }
                  : undefined
              }
              data-widget-id={item.id}
              data-widget-size={item.size}
              draggable={editing}
              onDragStart={() => onDragStart(item.id)}
              onDragOver={(e) => onDragOver(e, item.id)}
              onDragEnd={onDragEnd}
              className={`${sizeClass(item.size)} relative ${editing ? "rounded-2xl ring-1 ring-primary/30" : ""}`}
            >
              {editing && (
                <div className="absolute -top-2 right-1 z-10 flex items-center gap-0.5 rounded-full border border-border bg-background/95 px-1 py-0.5 shadow-md backdrop-blur">
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-1.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => move(item.id, -1)}
                    aria-label={`${widgetLabel} nach oben`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-1.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => move(item.id, 1)}
                    aria-label={`${widgetLabel} nach unten`}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    onClick={() => resize(item.id)}
                    aria-label={`${widgetLabel}: Größe ändern (aktuell ${sizeLabel(item.size)})`}
                  >
                    {sizeLabel(item.size)}
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded px-1.5 text-xs text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2"
                    onClick={() => remove(item.id)}
                    aria-label={`${widgetLabel} entfernen`}
                  >
                    ×
                  </button>
                  <span
                    className="cursor-grab px-1 text-[10px] text-muted-foreground"
                    title="Ziehen"
                  >
                    ⋮⋮
                  </span>
                </div>
              )}
              <div data-widget-body="" className={editing ? "pt-3 opacity-95" : ""}>
                {body ?? (
                  <div className="rounded-2xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                    {widgetLabel} (noch nicht verfügbar)
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!hasRenderableWidgets && (
        <div
          className="rounded-2xl border border-dashed border-primary/30 bg-gradient-to-br from-card/90 via-card/70 to-background/85 p-6 text-center shadow-sm backdrop-blur-sm"
          role="status"
          aria-live="polite"
        >
          <h3 className="font-semibold text-foreground">Deine Dashboard-Übersicht ist leer</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Wähle Widgets für deine Startseite oder stelle den vorhandenen Standard wieder her.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              ref={emptyStateActionRef}
              aria-expanded={isWidgetPickerOpen}
              aria-controls={widgetPickerId}
              onClick={() => {
                setEditing(true);
                setAddOpen(true);
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Widgets auswählen
            </button>
            <button
              type="button"
              onClick={restoreDefaultLayout}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card/70 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Standard wiederherstellen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
