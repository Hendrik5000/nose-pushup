import { useEffect, useRef, type CSSProperties } from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import { useGlide } from "@/hooks/useGlide";
import type { BrowserPlace } from "@/lib/browser-extras";
import { browserHost } from "@/lib/browser-omnibox";
import { BrowserSiteMark } from "./BrowserSiteMark";

export type OverviewTab = {
  id: string;
  title: string;
  place: BrowserPlace | null;
  excerpt: string;
};

/** Alle offenen Tabs als Karten. */
export function BrowserTabOverview({
  tabs,
  activeId,
  canReopen,
  onSelect,
  onClose,
  onNew,
  onReopen,
  onCloseAll,
  onDone,
}: {
  tabs: OverviewTab[];
  activeId: string;
  canReopen: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
  onReopen: () => void;
  onCloseAll: () => void;
  onDone: () => void;
}) {
  const grid = useRef<HTMLUListElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useGlide(grid, tabs.map((tab) => tab.id).join(" "));
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    grid.current?.querySelector("[data-active=true]")?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <section className="alo-browser-panel" aria-labelledby="alo-browser-tabs-title">
      <header className="alo-browser-panel-head">
        <h2 id="alo-browser-tabs-title" ref={title} tabIndex={-1}>
          {tabs.length === 1 ? "1 Tab" : `${tabs.length} Tabs`}
        </h2>
        <button
          type="button"
          className="alo-browser-icon"
          onClick={onReopen}
          disabled={!canReopen}
          aria-label="Geschlossenen Tab wieder öffnen"
          title="Geschlossenen Tab wieder öffnen"
        >
          <RotateCcw aria-hidden="true" />
        </button>
        <button type="button" className="alo-browser-text-button" onClick={onDone}>
          Fertig
        </button>
      </header>
      <ul className="alo-browser-cards" ref={grid}>
        {tabs.map((tab, index) => (
          <li
            key={tab.id}
            data-glide={tab.id}
            data-active={tab.id === activeId}
            className="alo-browser-card"
            style={{ "--i": Math.min(index, 7) } as CSSProperties}
          >
            <button
              type="button"
              className="alo-browser-card-open"
              onClick={() => onSelect(tab.id)}
              aria-current={tab.id === activeId || undefined}
            >
              <span className="alo-browser-card-title">
                {tab.place && <BrowserSiteMark place={tab.place} />}
                <strong>{tab.title}</strong>
              </span>
              <span className="alo-browser-card-body">
                {tab.excerpt ||
                  (tab.place
                    ? tab.place.kind === "url"
                      ? browserHost(tab.place.value)
                      : "Websuche"
                    : "Leerer Tab")}
              </span>
            </button>
            <button
              type="button"
              className="alo-browser-icon alo-browser-card-close"
              onClick={() => onClose(tab.id)}
              aria-label={`Tab ${tab.title} schließen`}
            >
              <X aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <footer className="alo-browser-panel-foot">
        <button type="button" className="alo-browser-text-button" onClick={onCloseAll}>
          Alle schließen
        </button>
        <button type="button" className="alo-browser-primary" onClick={onNew}>
          <Plus aria-hidden="true" /> Neuer Tab
        </button>
      </footer>
    </section>
  );
}
