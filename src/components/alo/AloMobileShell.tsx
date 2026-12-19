import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Dumbbell,
  Gamepad2,
  Grid2X2,
  House,
  Mail,
  MessageCircle,
  Search,
  Settings2,
  Sparkles,
  Store,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { ALARM_SETTINGS_EVENT, readSavedAlarmSettings, type AlarmSettings } from "@/lib/alarm";
import { browserGta6Storage } from "@/lib/gta6-progress";
import { HOME_OTHER_AREAS } from "@/lib/home-app-menus";
import { ALO_DOCK_KEY, ALO_DOCK_LIMIT, placeInAloDock, readAloDock } from "@/lib/alo-dock";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import "@/alo-mobile-shell.css";

type App = { id: string; label: string; href: string; Icon: LucideIcon; description?: string };
const apps: readonly App[] = [
  { id: "mira", label: "Mira", href: "/ai", Icon: Sparkles },
  { id: "nexus", label: "Nexus", href: "/chat", Icon: MessageCircle },
  { id: "dashboard", label: "Dashboard", href: "/?view=dashboard", Icon: House },
  { id: "training", label: "Training", href: "/training", Icon: Dumbbell },
  { id: "exercises", label: "Übungen", href: "/exercises", Icon: Activity },
  { id: "gta6", label: "GTA VI Hub", href: "/gta6", Icon: Gamepad2 },
  { id: "sport", label: "Sport", href: "/sports", Icon: Activity },
  { id: "marketplace", label: "Marketplace", href: "/marketplace", Icon: Store },
  { id: "games", label: "Spiele", href: "/games", Icon: Gamepad2 },
  { id: "tools", label: "Werkzeuge", href: "/tools", Icon: Wrench },
  { id: "postfach", label: "Postfach", href: "/postfach", Icon: Mail },
  { id: "settings", label: "Einstellungen", href: "/profile", Icon: Settings2 },
  ...HOME_OTHER_AREAS.map(({ to, label, icon, description }) => ({
    id: to.slice(1),
    href: to,
    label,
    Icon: icon,
    description,
  })),
];
const byId = new Map(apps.map((app) => [app.id, app]));
const allowed = new Set(byId.keys());

export function AloMobileShell({
  userId,
  library,
  pathname,
  children,
}: {
  userId: string;
  library: boolean;
  pathname: string;
  children: ReactNode;
}) {
  const [storage] = useState(() => browserGta6Storage(userId));
  const [pins, setPins] = useState(() => readAloDock(storage, allowed));
  const [filter, setFilter] = useState("");
  const [savedAlarm, setSavedAlarm] = useState<AlarmSettings | null>(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [dragged, setDragged] = useState<App | null>(null);
  const drag = useRef<{
    id: string;
    pointer: number;
    x: number;
    y: number;
    active: boolean;
  } | null>(null);

  useEffect(() => {
    document.documentElement.dataset.aloMobileShell = "true";
    return () => {
      delete document.documentElement.dataset.aloMobileShell;
    };
  }, []);

  useEffect(() => {
    if (!library) return;
    const loadAlarm = () => setSavedAlarm(readSavedAlarmSettings(userId));
    loadAlarm();
    window.addEventListener(ALARM_SETTINGS_EVENT, loadAlarm);
    window.addEventListener("storage", loadAlarm);
    return () => {
      window.removeEventListener(ALARM_SETTINGS_EVENT, loadAlarm);
      window.removeEventListener("storage", loadAlarm);
    };
  }, [library, userId]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function save(next: string[], label: string) {
    setPins(next);
    try {
      const json = JSON.stringify(next);
      storage?.setItem(ALO_DOCK_KEY, json);
      if (storage?.getItem(ALO_DOCK_KEY) !== json) throw new Error();
      setNotice(label);
    } catch {
      setNotice(label + " Nur für diese Sitzung.");
    }
  }

  function place(id: string, index: number) {
    const app = byId.get(id);
    if (!app) return;
    if (!pins.includes(id) && pins.length >= ALO_DOCK_LIMIT) {
      setNotice("Dock ist voll. Entferne zuerst eine App unter Dock bearbeiten.");
      return;
    }
    const next = placeInAloDock(pins, id, index, allowed);
    save(next, app.label + " ist im Dock.");
  }

  function grab(e: PointerEvent<HTMLButtonElement>, app: App) {
    if (e.button !== 0 || !e.isPrimary) return;
    drag.current = { id: app.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, active: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (state?.pointer !== e.pointerId || state.active) return;
    if (Math.hypot(e.clientX - state.x, e.clientY - state.y) < 8) return;
    state.active = true;
    setDragged(byId.get(state.id) ?? null);
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (state?.pointer !== e.pointerId) return;
    if (state.active) {
      const target = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest("[data-alo-dock-drop]");
      const value = target?.getAttribute("data-alo-dock-drop");
      if (value != null) place(state.id, value === "" ? pins.length : Number(value));
      else setNotice("Ziehe die App bis in das Dock.");
    } else if (library && !pins.includes(state.id)) {
      place(state.id, pins.length);
    }
    drag.current = null;
    setDragged(null);
  }
  function cancelDrag() {
    drag.current = null;
    setDragged(null);
  }
  const query = filter.trim().toLocaleLowerCase("de");
  const visible = apps.filter(({ label, description }) =>
    `${label} ${description ?? ""}`.toLocaleLowerCase("de").includes(query),
  );

  return (
    <div
      className="alo-mobile-shell"
      data-alo-library={library || undefined}
      data-alo-nexus={pathname === "/chat" || undefined}
    >
      {library ? (
        <AloErrorBoundary section="App-Bibliothek">
          <main className="alo-shell-library" aria-labelledby="alo-shell-library-title">
            <header className="alo-shell-head">
              <Link to="/ai" aria-label="Zurück zu Mira">
                <ChevronLeft aria-hidden="true" />
              </Link>
              <h1 id="alo-shell-library-title">Alo-Apps</h1>
              <Link to="/profile" aria-label="Einstellungen">
                <Settings2 aria-hidden="true" />
              </Link>
            </header>
            <nav className="alo-shell-grid" aria-label="Alle Alo-Apps">
              {visible.map((app) => (
                <article key={app.id} className="alo-shell-tile">
                  <a href={app.href} title={app.description}>
                    <span>
                      {app.label}
                      {app.id === "alarm" && savedAlarm && (
                        <small className="alo-shell-app-detail">
                          Täglich {savedAlarm.time} · {savedAlarm.enabled ? "Ein" : "Aus"}
                        </small>
                      )}
                    </span>
                    <app.Icon aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    aria-label={app.label + " ins Dock ziehen oder hinzufügen"}
                    title={app.label + " ins Dock"}
                    onPointerDown={(e) => grab(e, app)}
                    onPointerMove={move}
                    onPointerUp={release}
                    onPointerCancel={cancelDrag}
                    onLostPointerCapture={cancelDrag}
                    onClick={(e) => {
                      if (e.detail === 0 && !pins.includes(app.id)) place(app.id, pins.length);
                    }}
                  >
                    <CirclePlus aria-hidden="true" />
                  </button>
                </article>
              ))}
              {visible.length === 0 && <p role="status">Keine passende App gefunden.</p>}
            </nav>
            <div className="alo-shell-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Apps suchen"
                placeholder="Apps suchen"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <button
                type="button"
                aria-label="Dock bearbeiten"
                aria-expanded={editing}
                onClick={() => setEditing(!editing)}
              >
                Dock
              </button>
            </div>
          </main>
        </AloErrorBoundary>
      ) : (
        children
      )}
      {library && editing && (
        <section className="alo-shell-edit" aria-label="Dock bearbeiten">
          {pins.length === 0 && <p>Das Dock ist leer. Wähle eine App aus der Bibliothek.</p>}
          {pins.map((id, i) => (
            <div key={id}>
              <span>{byId.get(id)?.label}</span>
              <button
                type="button"
                disabled={i === 0}
                aria-label={byId.get(id)?.label + " nach links"}
                onClick={() => place(id, i - 1)}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={i === pins.length - 1}
                aria-label={byId.get(id)?.label + " nach rechts"}
                onClick={() => place(id, i + 1)}
              >
                <ChevronRight aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={byId.get(id)?.label + " aus Dock entfernen"}
                onClick={() =>
                  save(
                    pins.filter((x) => x !== id),
                    "Aus Dock entfernt.",
                  )
                }
              >
                <X aria-hidden="true" />
              </button>
            </div>
          ))}
        </section>
      )}
      <nav
        className="alo-shell-dock"
        aria-label="Alo-Dock"
        data-alo-dock-drop=""
        data-dragging={dragged ? true : undefined}
      >
        {dragged && <span className="alo-shell-drop-label">{dragged.label} hier ablegen</span>}
        {pins.map((id, i) => {
          const app = byId.get(id);
          if (!app) return null;
          return (
            <div key={id} data-alo-dock-drop={i}>
              <a
                href={app.href}
                aria-label={app.label}
                title={app.label}
                aria-current={!library && pathname === app.href ? "page" : undefined}
              >
                <app.Icon aria-hidden="true" />
              </a>
              {library && editing && (
                <button
                  className="alo-dock-grab"
                  type="button"
                  aria-label={app.label + " im Dock ziehen"}
                  onPointerDown={(e) => grab(e, app)}
                  onPointerMove={move}
                  onPointerUp={release}
                  onPointerCancel={cancelDrag}
                  onLostPointerCapture={cancelDrag}
                >
                  <Grid2X2 aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
        <Link
          to="/areas"
          className="alo-dock-library"
          aria-label="App-Bibliothek"
          title="App-Bibliothek"
          aria-current={library ? "page" : undefined}
        >
          <Grid2X2 aria-hidden="true" />
        </Link>
      </nav>
      <p className="alo-shell-notice" role="status">
        {notice}
      </p>
    </div>
  );
}
