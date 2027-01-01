import { useRouterState } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { hasAloStartDock } from "@/lib/alo-area-dock";
import "@/alo-mobile-shell.css";
import "./alo-start-frame.css";

const DOCK_PLACES = [1, 2, 3, 4, 5];
const subscribe = () => () => {};
const clientReady = () => true;
const beforeHydration = () => false;

/**
 * The pending frame has exactly the same markup before and during hydration. The head
 * script hides the placeholder on the initial login or dock-less route, and after hydration
 * the current router state takes over its visibility without changing the markup shape.
 */
export function AloStartFrame() {
  const dock = useRouterState({
    select: ({ location: { pathname, search } }) =>
      hasAloStartDock(pathname, Boolean((search as { game?: unknown }).game)),
  });
  const ready = useSyncExternalStore(subscribe, clientReady, beforeHydration);
  return (
    <div className="alo-mobile-shell alo-start-frame">
      <div className="studio-pending" role="status" aria-label="Alo wird geladen">
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
      <div
        className="alo-shell-dock alo-start-dock"
        aria-hidden="true"
        data-client-ready={ready ? "" : undefined}
        hidden={ready && !dock}
      >
        {DOCK_PLACES.map((place) => (
          <div key={place}>
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
