import { useRouterState } from "@tanstack/react-router";
import { hasAloDock } from "@/lib/alo-area-dock";
import { getAloStartRedirect } from "@/lib/alo-start-page";
import "@/alo-mobile-shell.css";
import "./alo-start-frame.css";

const DOCK_PLACES = [1, 2, 3, 4, 5];

/**
 * What the signed-in area shows while its code is on the way: the dock's place at the lower
 * edge and a calm waiting sign. It is part of the first answer of the server, so it stands
 * before any script has run. The places stay empty, because the pinned apps are only known on
 * the device. A running game or workout has no dock, and neither has the login: without a
 * session the start script hides it.
 */
export function AloStartFrame() {
  const dock = useRouterState({
    select: ({ location: { pathname, search } }) =>
      hasAloDock(
        getAloStartRedirect(pathname) ?? pathname,
        Boolean((search as { game?: unknown }).game),
      ),
  });
  return (
    <div className="alo-mobile-shell alo-start-frame">
      <div className="studio-pending" role="status" aria-label="Alo wird geladen">
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
      {dock && (
        <div className="alo-shell-dock alo-start-dock" aria-hidden="true">
          {DOCK_PLACES.map((place) => (
            <div key={place}>
              <span />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
