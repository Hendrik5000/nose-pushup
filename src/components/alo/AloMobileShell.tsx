import { useQuickMenu } from "./AloQuickMenu";
import { feedbackTap } from "@/lib/feedback";
import { AloDay } from "./AloDay";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Check,
  Dumbbell,
  Globe,
  GraduationCap,
  GripVertical,
  Gamepad2,
  Grid2X2,
  LayoutDashboard,
  Laptop,
  Mail,
  MessageCircle,
  Search,
  PanelBottom,
  Settings2,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  ALARM_SETTINGS_EVENT,
  readSavedAlarmSettings,
  type AlarmSettings,
} from "@/lib/alarm";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { recentApps, visibleShortcuts } from "@/lib/alo-day";
import { browserGta6Storage } from "@/lib/gta6-progress";
import { getAdminAreaAccessStatus } from "@/lib/admin.functions";
import {
  resolveLibraryAdminAccess,
  type AdminAccessStatus,
} from "@/lib/admin-access-status";
import { HOME_OTHER_AREAS } from "@/lib/home-app-menus";
import {
  ALO_LIBRARY_QUERY_LIMIT,
  libraryQueryStorage,
  filterLibraryAppsByQuery,
  matchesLibraryQuery,
  readLibraryQuery,
  saveLibraryQuery,
} from "@/lib/alo-library-search";
import {
  aloAppSection,
  filterAloAppsForAccess,
  groupAloApps,
} from "@/lib/alo-app-sections";
import { activeAloDockPin } from "@/lib/alo-dock-active";
import { hasAloAreaDock, hasAloAreaTabs } from "@/lib/alo-area-dock";
import { AppNavigation } from "@/components/TopNav";
import {
  ALO_DOCK_DEFAULTS,
  ALO_DOCK_LIMIT,
  aloDockLibraryAfterIndex,
  placeInAloDock,
  replaceAloDockPin,
} from "@/lib/alo-dock";
import {
  ALO_DOCK_FOLDERS_KEY,
  readAloDockReleaseState,
  migrateAloDockDefaults,
  sanitizeAloDockLayout,
  type AloDockFolder,
  type AloDockLayout,
} from "@/lib/alo-dock-folders";
import { AloDockFolderEditor } from "./AloDockFolderEditor";
import { AloDockProfiles } from "./AloDockProfiles";
import {
  readDockProfiles,
  resolveDockLayout,
  updateDockLayout,
  setDockSeparation,
  serializeDockWithProfiles,
  type DockProfiles,
  type DockViewport,
} from "@/lib/alo-dock-profiles";
import { AloArtwork } from "./AloArtwork";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import "@/alo-mobile-shell.css";
import "@/alo-dock-folders.css";
import "@/alo-motion.css";
import "@/alo-interaction.css";
import { useAloAppLink } from "@/hooks/useAloAppLink";
import { AloDockGlider } from "./AloDockGlider";
import "@/alo-library-polish.css";

type App = {
  id: string;
  label: string;
  href: string;
  Icon: LucideIcon;
  description?: string;
  external?: true;
  adminOnly?: boolean;
};
/** Mira's own monochrome ribbon mark, deliberately kept independent of the Alo logo. */
function MiraDockMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-mira-dock-mark
    >
      <path d="M12 12C8 12 4.2 9.5 6 6.5S12 5.3 12 12s4.2 8.5 6 5.5S16 12 12 12Z" />
      <path d="M12 12c0-4 2.5-7.8 5.5-6S18.7 12 12 12s-8.5 4.2-5.5 6S12 16 12 12Z" />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DockAppIcon({ app }: { app: App }) {
  return app.id === "mira" ? <MiraDockMark /> : <app.Icon aria-hidden="true" />;
}

/** The picture of an app wherever it stands for itself: library, folders, dock editor. */
function AppPicture({ app }: { app: App }) {
  return app.id === "mira" ? (
    <span className="alo-artwork" aria-hidden="true">
      <MiraDockMark />
    </span>
  ) : (
    <AloArtwork id={app.id} fallback={<app.Icon aria-hidden="true" />} />
  );
}

/** A folder shows what is inside, so two folders never look the same. */
function FolderPicture({ apps: inside }: { apps: readonly App[] }) {
  return (
    <span className="alo-folder-picture" aria-hidden="true">
      {inside.slice(0, 4).map((app) => (
        <DockAppIcon app={app} key={app.id} />
      ))}
    </span>
  );
}

function externalAppAttributes(app: App) {
  return app.external ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

const apps: readonly App[] = [
  { id: "mira", label: "Mira", href: "/ai", Icon: Sparkles },
  { id: "nexus", label: "Nexus", href: "/chat", Icon: MessageCircle },
  {
    id: "neonhain-city-drive",
    label: "Neonhain",
    href: "/games?game=neonhain-city-drive",
    Icon: Gamepad2,
    description: "Neonhain Vector",
  },
  { id: "training", label: "Training", href: "/training", Icon: Dumbbell },
  { id: "exercises", label: "Übungen", href: "/exercises", Icon: Activity },
  { id: "gta6", label: "GTA VI Hub", href: "/gta6", Icon: Gamepad2 },
  {
    id: "sport",
    label: "Alo Sports",
    href: "/sports",
    Icon: Activity,
    description: "Fußball, Spieltage und Tabelle",
  },
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    Icon: LayoutDashboard,
    description: "Widgets, Tageswerte und Aufgaben",
  },
  {
    id: "marketplace",
    label: "Marketplace",
    href: "/marketplace",
    Icon: Store,
  },
  { id: "games", label: "Spiele", href: "/games", Icon: Gamepad2 },
  {
    id: "darts",
    label: "Dart-Duell",
    href: "/tools?game=darts",
    Icon: Target,
    description: "Admin-Testspiel gegen Alo-KI",
    adminOnly: true,
  },
  { id: "tools", label: "Werkzeuge", href: "/tools", Icon: Wrench },
  {
    id: "coach",
    label: "Coach",
    href: "/coach",
    Icon: GraduationCap,
    description: "Trainingsplan und Fragen zum Training",
  },
  {
    id: "browser",
    label: "Browser",
    href: "/browser",
    Icon: Globe,
    description: "Im Internet suchen und lesen",
  },
  {
    id: "mira-devices",
    label: "Geräte",
    href: "/mira-devices",
    Icon: Laptop,
    description: "Computer mit Mira verbinden",
  },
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

export function AloMobileShell(props: {
  userId: string;
  library: boolean;
  pathname: string;
  children: ReactNode;
}) {
  return <AccountAloMobileShell key={props.userId} {...props} />;
}
function AccountAloMobileShell({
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
  const [baseLayout, setBaseLayout] = useState(
    () => readAloDockReleaseState(storage, allowed).layout,
  );
  const [profiles, setProfiles] = useState(() =>
    readDockProfiles(storage, baseLayout, allowed),
  );
  const [viewport, setViewport] = useState<DockViewport>("phone");
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => {
      setViewport(query.matches ? "wide" : "phone");
      setReplacement(null);
      setOpenFolderId(null);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const layout = useMemo(
    () => resolveDockLayout(baseLayout, profiles, viewport, allowed),
    [baseLayout, profiles, viewport],
  );
  const { pins, folders } = layout;
  useEffect(() => {
    const migrated = migrateAloDockDefaults(storage, allowed);
    if (migrated) setBaseLayout(migrated);
  }, [storage]);
  const openApp = useAloAppLink();
  const router = useRouter();
  /** Where a tap is leading: the marker moves at once, while the page is still loading. */
  const target = useRouterState({ select: (state) => state.location.pathname });
  const headingToLibrary = target === "/areas";
  const activePin = headingToLibrary
    ? null
    : activeAloDockPin(target, apps, pins, folders);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const folderDialog = useRef<HTMLDialogElement>(null);
  const openFolder = folders.find((folder) => folder.id === openFolderId);
  const pinAllowed = new Set([
    ...allowed,
    ...folders.map((folder) => folder.id),
  ]);
  const getLabel = (id: string) =>
    byId.get(id)?.label ??
    folders.find((folder) => folder.id === id)?.label ??
    "";
  const [filter, setFilter] = useState(() =>
    readLibraryQuery(libraryQueryStorage(), userId),
  );
  function updateFilter(value: string) {
    const next = value.slice(0, ALO_LIBRARY_QUERY_LIMIT);
    setFilter(next);
    saveLibraryQuery(libraryQueryStorage(), userId, next);
  }
  const [adminAccess, setAdminAccess] = useState<{
    userId: string;
    status: AdminAccessStatus;
  } | null>(null);
  const [adminAccessAttempt, setAdminAccessAttempt] = useState(0);
  useEffect(() => {
    setAdminAccess(null);
    if (!library || !userId) return;
    let active = true;
    void getAdminAreaAccessStatus()
      .then((status) => {
        if (active) setAdminAccess({ userId, status });
      })
      .catch(() => {
        if (active) setAdminAccess({ userId, status: "unavailable" });
      });
    return () => {
      active = false;
    };
  }, [library, userId, adminAccessAttempt]);
  function retryAdminAccess() {
    setAdminAccess(null);
    setAdminAccessAttempt((attempt) => attempt + 1);
  }

  const [savedAlarm, setSavedAlarm] = useState<AlarmSettings | null>(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [replacement, setReplacement] = useState<{
    userId: string;
    incoming: string;
    pins: string[];
  } | null>(null);
  const replacementRef = useRef<HTMLHeadingElement>(null);
  const dockEditRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const currentReplacement =
    library && editing && replacement?.userId === userId ? replacement : null;
  useEffect(() => {
    setReplacement(null);
  }, [library, userId]);
  useEffect(() => {
    if (currentReplacement) replacementRef.current?.focus();
  }, [currentReplacement]);
  const [dragged, setDragged] = useState<string | null>(null);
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
    const dialog = folderDialog.current;
    if (openFolderId && dialog && !dialog.open) {
      dialog.showModal();
      // The place in the layout: the box on screen is already being scaled by the animation.
      const { offsetLeft, offsetTop } = dialog;
      dialog.style.transformOrigin = `calc(var(--folder-x) - ${offsetLeft}px) calc(var(--folder-y) - ${offsetTop}px)`;
    }
  }, [openFolderId]);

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

  function persist(
    nextBase: AloDockLayout,
    nextProfiles: DockProfiles,
    label: string,
  ) {
    setBaseLayout(nextBase);
    setProfiles(nextProfiles);
    try {
      const json = serializeDockWithProfiles(nextBase, nextProfiles);
      storage?.setItem(ALO_DOCK_FOLDERS_KEY, json);
      if (storage?.getItem(ALO_DOCK_FOLDERS_KEY) !== json) throw new Error();
      setNotice(label);
    } catch {
      setNotice(label + " Nur für diese Sitzung.");
    }
  }

  function save(next: AloDockLayout, label: string) {
    const updated = updateDockLayout(
      baseLayout,
      profiles,
      viewport,
      next,
      allowed,
    );
    persist(updated.base, updated.profiles, label);
  }
  function saveProfiles(next: DockProfiles, label: string) {
    setReplacement(null);
    setOpenFolderId(null);
    const updated =
      next.separate !== profiles.separate
        ? setDockSeparation(next, baseLayout, next.separate)
        : next;
    persist(baseLayout, updated, label);
  }

  function place(id: string, index: number) {
    if (!pinAllowed.has(id)) return;
    if (!pins.includes(id) && pins.length >= ALO_DOCK_LIMIT) {
      if (library && byId.has(id)) {
        setReplacement({ userId, incoming: id, pins: [...pins] });
        setEditing(true);
      } else {
        setNotice(
          "Dock ist voll. Entferne zuerst einen Eintrag unter Dock bearbeiten.",
        );
      }
      return;
    }
    const next = placeInAloDock(pins, id, index, pinAllowed);
    save({ ...layout, pins: next }, getLabel(id) + " ist im Dock.");
  }

  function confirmReplacement(outgoing: string) {
    if (!currentReplacement || !byId.has(currentReplacement.incoming)) return;
    const next = replaceAloDockPin(
      pins,
      currentReplacement.pins,
      currentReplacement.incoming,
      outgoing,
      pinAllowed,
    );
    setReplacement(null);
    dockEditRef.current?.focus();
    if (!next) {
      setNotice("Das Dock hat sich geändert. Wähle die App erneut.");
      return;
    }
    save(
      { ...layout, pins: next },
      getLabel(currentReplacement.incoming) + " ist im Dock.",
    );
  }

  function saveFolder(draft: Omit<AloDockFolder, "id"> & { id?: string }) {
    let n = 1;
    while (folders.some((folder) => folder.id === `folder:${n}`)) n++;
    const id = draft.id ?? `folder:${n}`;
    const folder = { ...draft, id };
    const nextFolders = draft.id
      ? folders.map((item) => (item.id === id ? folder : item))
      : [...folders, folder];
    const canPin = !draft.id && pins.length < ALO_DOCK_LIMIT;
    save(
      sanitizeAloDockLayout(
        { folders: nextFolders, pins: canPin ? [...pins, id] : pins },
        allowed,
      ),
      canPin
        ? "Ordner im Dock gespeichert."
        : draft.id
          ? "Ordner gespeichert."
          : "Ordner gespeichert. Im Dock ist noch kein Platz.",
    );
  }

  function grab(e: PointerEvent<HTMLButtonElement>, id: string) {
    if (e.button !== 0 || !e.isPrimary) return;
    // In the normal library a swipe starting on Plus still scrolls. Explicit
    // touch drag-and-drop is available when Dock editing is open.
    if (library && !editing && e.pointerType === "touch") return;
    drag.current = {
      id,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      active: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (state?.pointer !== e.pointerId || state.active) return;
    if (Math.hypot(e.clientX - state.x, e.clientY - state.y) < 8) return;
    state.active = true;
    setDragged(state.id);
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (state?.pointer !== e.pointerId) return;
    if (state.active) {
      const target = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest("[data-alo-dock-drop]");
      const value = target?.getAttribute("data-alo-dock-drop");
      if (value != null)
        place(state.id, value === "" ? pins.length : Number(value));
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
  const libraryAccess = resolveLibraryAdminAccess(userId, adminAccess);
  const canSeeAdmin = library && libraryAccess === "granted";
  const visible = filterLibraryAppsByQuery(
    filterAloAppsForAccess(apps, canSeeAdmin),
    filter,
    ({ id }) => aloAppSection(id).label,
  );
  const sections = groupAloApps(visible);
  const showAdmin =
    canSeeAdmin &&
    matchesLibraryQuery(filter, "Admin", "Alo Verwaltung Adminzugriffe");
  const showLeitstelle =
    canSeeAdmin &&
    matchesLibraryQuery(
      filter,
      "Alo Leitstelle",
      "Admin Agenten Projekt Aufgaben",
    );

  const appsIn = (id: string) => {
    const app = byId.get(id);
    if (app) return [app];
    const inside = folders.find((folder) => folder.id === id)?.apps ?? [];
    return inside.flatMap((one) => byId.get(one) ?? []);
  };
  const pinPicture = (id: string) =>
    byId.has(id) ? (
      <AppPicture app={byId.get(id)!} />
    ) : (
      <FolderPicture apps={appsIn(id)} />
    );

  const quick = useQuickMenu(userId, pathname, (close) => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(scopedStorageKey("alo-recent-apps", userId));
    } catch {
      // Without storage there is simply no list of the last apps.
    }
    const recent = visibleShortcuts(apps, recentApps(saved)).filter(
      ({ href, external, adminOnly }) =>
        href !== pathname && !external && !adminOnly,
    );
    return (
      <>
        <div className="alo-actions">
          <button
            type="button"
            aria-label="Dock anpassen"
            onClick={() => {
              setReplacement(null);
              setEditing(true);
              close();
              if (!library) void router.navigate({ to: "/areas" });
            }}
          >
            <span aria-hidden="true">
              <PanelBottom />
            </span>
            <span>
              <strong>Dock anpassen</strong>
              <small>Apps und Ordner auswählen, tauschen und sortieren</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        {recent.length > 0 && (
          <section className="alo-recent" aria-label="Zuletzt geöffnet">
            <h3>Zuletzt geöffnet</h3>
            <div>
              {recent.map((app) => (
                <a
                  key={app.id}
                  href={app.href}
                  onClick={(event) => {
                    openApp(event);
                    close();
                  }}
                >
                  <AppPicture app={app} />
                  {app.label}
                </a>
              ))}
            </div>
          </section>
        )}
      </>
    );
  });
  const libraryLink = (
    <Link
      to="/areas"
      className="alo-dock-library"
      {...quick.handlers}
      aria-label="App-Bibliothek"
      title="Apps · Für Schnellaktionen gedrückt halten oder Umschalt+F10"
      aria-current={headingToLibrary ? "page" : undefined}
    >
      <Grid2X2 aria-hidden="true" />
      <span className="alo-dock-label" aria-hidden="true">
        Apps
      </span>
    </Link>
  );

  return (
    <div
      className="alo-mobile-shell"
      data-alo-library={library || undefined}
      data-alo-library-editing={library && editing ? true : undefined}
      data-alo-nexus={pathname === "/chat" || undefined}
      data-alo-mira={pathname === "/ai" || undefined}
      data-alo-dashboard={pathname === "/dashboard" || undefined}
      data-alo-area-dock={hasAloAreaDock(pathname) || undefined}
      data-alo-app-dock={
        pathname === "/gta6" ||
        pathname === "/clubs" ||
        pathname === "/alarm" ||
        hasAloAreaDock(pathname) ||
        undefined
      }
    >
      {quick.dialog}
      {!library && (
        <AloDay
          key={userId}
          userId={userId}
          pathname={pathname}
          apps={apps}
          show={false}
        />
      )}
      {library ? (
        <AloErrorBoundary section="App-Bibliothek">
          <main
            className="alo-shell-library"
            aria-labelledby="alo-shell-library-title"
          >
            <div
              className="alo-shell-library-scroll"
              role="region"
              aria-label="App-Liste"
              tabIndex={0}
            >
              <header className="alo-shell-head">
                <Link to="/ai" aria-label="Zurück zu Mira">
                  <ChevronLeft aria-hidden="true" />
                </Link>
                <h1 id="alo-shell-library-title">Alo-Apps</h1>
                <Link to="/profile" aria-label="Einstellungen">
                  <Settings2 aria-hidden="true" />
                </Link>
              </header>
              <AloDay
                key={userId}
                userId={userId}
                pathname={pathname}
                apps={apps}
                show={!filter && !editing}
              />
              {showAdmin && (
                <a
                  href="/admin"
                  onClick={openApp}
                  className="mb-2 flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 py-2 text-foreground"
                >
                  <ShieldCheck
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Admin</span>
                    <span className="block text-xs text-muted-foreground">
                      Verwaltung
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              )}
              {showLeitstelle && (
                <a
                  href="/admin#admin-leitstelle-title"
                  onClick={openApp}
                  className="mb-3 flex min-h-14 items-center gap-3 rounded-2xl bg-card px-4 py-2 text-foreground"
                >
                  <ShieldCheck
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">
                      Alo Leitstelle
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Admin · Projekt und Aufgaben
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              )}
              {libraryAccess === "unavailable" && (
                <div className="alo-shell-hint">
                  <p role="status">
                    Weitere Apps konnten nicht geprüft werden.
                  </p>
                  <button type="button" onClick={retryAdminAccess}>
                    Erneut prüfen
                  </button>
                </div>
              )}
              <nav className="alo-shell-groups" aria-label="Alle Alo-Apps">
                {sections.map((section) => (
                  <section
                    key={section.id}
                    aria-labelledby={`alo-library-section-${section.id}`}
                    className="alo-shell-group"
                  >
                    <h2
                      id={`alo-library-section-${section.id}`}
                      className="alo-shell-group-heading"
                    >
                      {section.label} <span>{section.apps.length}</span>
                    </h2>
                    <div className="alo-shell-grid">
                      {section.apps.map((app) => (
                        <article
                          key={app.id}
                          className="alo-shell-tile"
                          data-pinned={pins.includes(app.id) || undefined}
                        >
                          <a
                            href={app.href}
                            onClick={openApp}
                            title={app.description}
                            {...externalAppAttributes(app)}
                          >
                            <span>
                              {app.label}
                              {app.external && (
                                <small className="alo-shell-app-detail">
                                  {app.description}
                                </small>
                              )}
                              {app.id === "alarm" && savedAlarm && (
                                <small className="alo-shell-app-detail">
                                  Täglich {savedAlarm.time} ·{" "}
                                  {savedAlarm.enabled ? "Ein" : "Aus"}
                                </small>
                              )}
                            </span>
                            <AppPicture app={app} />
                          </a>
                          <button
                            type="button"
                            aria-label={
                              pins.includes(app.id)
                                ? app.label +
                                  " ist bereits im Dock; zum Verschieben ziehen"
                                : pins.length >= ALO_DOCK_LIMIT
                                  ? "Dock-Platz für " + app.label + " auswählen"
                                  : app.label +
                                    " ins Dock ziehen oder hinzufügen"
                            }
                            title={
                              pins.includes(app.id)
                                ? "Bereits im Dock"
                                : pins.length >= ALO_DOCK_LIMIT
                                  ? "Dock-Platz auswählen"
                                  : app.label + " ins Dock"
                            }
                            onPointerDown={(e) => grab(e, app.id)}
                            onPointerMove={move}
                            onPointerUp={release}
                            onPointerCancel={cancelDrag}
                            onLostPointerCapture={cancelDrag}
                            onClick={(e) => {
                              const touchTap =
                                (e.nativeEvent as globalThis.PointerEvent)
                                  .pointerType === "touch";
                              if (pins.includes(app.id)) {
                                if (e.detail === 0 || touchTap)
                                  setNotice(
                                    app.label + " ist bereits im Dock.",
                                  );
                                return;
                              }
                              if (e.detail === 0 || (touchTap && !editing))
                                place(app.id, pins.length);
                            }}
                          >
                            {pins.includes(app.id) ? (
                              <Check aria-hidden="true" />
                            ) : (
                              <CirclePlus aria-hidden="true" />
                            )}
                          </button>
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
                {visible.length === 0 && !showAdmin && !showLeitstelle && (
                  <p role="status">
                    {libraryAccess === "pending"
                      ? "Weitere Apps werden geprüft …"
                      : libraryAccess === "unavailable"
                        ? "Keine passenden Apps in den verfügbaren Ergebnissen."
                        : "Keine passende App gefunden."}
                  </p>
                )}
              </nav>
            </div>
            <div className="alo-shell-search" data-alo-field>
              <Search aria-hidden="true" />
              <input
                type="search"
                ref={searchInputRef}
                aria-label="Apps suchen"
                placeholder="Apps suchen"
                value={filter}
                maxLength={ALO_LIBRARY_QUERY_LIMIT}
                onChange={(e) => updateFilter(e.target.value)}
              />
              {filter && (
                <button
                  type="button"
                  aria-label="App-Suche zurücksetzen"
                  onClick={() => {
                    updateFilter("");
                    searchInputRef.current?.focus();
                  }}
                >
                  <X aria-hidden="true" size={18} />
                </button>
              )}
              <button
                type="button"
                ref={dockEditRef}
                aria-label="Dock bearbeiten"
                title={`${pins.length} von ${ALO_DOCK_LIMIT} belegten Plätzen`}
                aria-expanded={editing}
                onClick={() => {
                  setReplacement(null);
                  setEditing(!editing);
                }}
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
          <header>
            <h2 ref={replacementRef} tabIndex={-1}>
              {currentReplacement
                ? `${getLabel(currentReplacement.incoming)} ins Dock`
                : "Dein Dock"}
              <small>
                {currentReplacement
                  ? "Alle Plätze sind belegt. Welcher Eintrag macht Platz?"
                  : `${pins.length} von ${ALO_DOCK_LIMIT} Plätzen belegt`}
              </small>
            </h2>
            <button
              type="button"
              className="alo-shell-edit-text"
              onClick={() => {
                if (currentReplacement) setReplacement(null);
                else setEditing(false);
                dockEditRef.current?.focus();
              }}
            >
              {currentReplacement ? "Abbrechen" : "Fertig"}
            </button>
          </header>
          {currentReplacement ? (
            <div className="alo-shell-replace">
              {currentReplacement.pins.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={`${getLabel(id)} ersetzen`}
                  onClick={() => confirmReplacement(id)}
                >
                  {pinPicture(id)}
                  <span>{getLabel(id)}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              {pins.length === 0 && (
                <p>Das Dock ist leer. Wähle eine App aus der Bibliothek.</p>
              )}
              {pins.length > 0 && (
                <ol>
                  {pins.map((id, i) => (
                    <li key={id}>
                      {pinPicture(id)}
                      <span>{getLabel(id)}</span>
                      <button
                        type="button"
                        disabled={i === 0}
                        aria-label={getLabel(id) + " nach links"}
                        onClick={() => place(id, i - 1)}
                      >
                        <ChevronLeft aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={i === pins.length - 1}
                        aria-label={getLabel(id) + " nach rechts"}
                        onClick={() => place(id, i + 1)}
                      >
                        <ChevronRight aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={getLabel(id) + " aus Dock entfernen"}
                        onClick={() =>
                          save(
                            { ...layout, pins: pins.filter((x) => x !== id) },
                            "Aus Dock entfernt.",
                          )
                        }
                      >
                        <X aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <AloDockFolderEditor
                apps={filterAloAppsForAccess([...byId.values()], canSeeAdmin)}
                folders={folders}
                pins={pins}
                onSave={saveFolder}
                onPin={(id) => place(id, pins.length)}
                onDelete={(id) =>
                  save(
                    {
                      pins: pins.filter((pin) => pin !== id),
                      folders: folders.filter((folder) => folder.id !== id),
                    },
                    "Ordner gelöscht. Deine Apps bleiben erhalten.",
                  )
                }
              />
              <AloDockProfiles
                profiles={profiles}
                viewport={viewport}
                pins={pins}
                onProfiles={saveProfiles}
                onApply={(profilePins) => {
                  setReplacement(null);
                  setOpenFolderId(null);
                  save(
                    { ...layout, pins: profilePins },
                    "Dock-Profil angewendet.",
                  );
                }}
              />
              <button
                type="button"
                className="alo-shell-edit-text"
                onClick={() =>
                  save(
                    sanitizeAloDockLayout(
                      { ...layout, pins: [...ALO_DOCK_DEFAULTS] },
                      allowed,
                    ),
                    "Standard-Dock wiederhergestellt. Deine Ordner bleiben erhalten.",
                  )
                }
              >
                Standard-Dock wiederherstellen
              </button>
            </>
          )}
        </section>
      )}
      {hasAloAreaTabs(pathname) && <AppNavigation docked />}
      <nav
        className="alo-shell-dock alo-shell-dock-folders"
        aria-label="Alo-Dock"
        data-alo-dock-drop=""
        data-dragging={dragged ? true : undefined}
      >
        <AloDockGlider
          current={headingToLibrary ? "library" : activePin}
          pins={pins}
        />
        {dragged && (
          <span className="alo-shell-drop-label">
            {getLabel(dragged)} hier ablegen
          </span>
        )}
        {pins.length === 0 && libraryLink}
        {pins.map((id, i) => {
          const app = byId.get(id);
          const folder = folders.find((item) => item.id === id);
          if (!app && !folder) return null;
          return (
            <Fragment key={id}>
              <div data-alo-dock-drop={i}>
                {app ? (
                  <a
                    href={app.href}
                    onClick={openApp}
                    {...externalAppAttributes(app)}
                    aria-label={app.label}
                    title={app.label}
                    aria-current={activePin === id ? "page" : undefined}
                  >
                    <DockAppIcon app={app} />
                    <span className="alo-dock-label" aria-hidden="true">
                      {app.label}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    className="alo-dock-folder-launch"
                    aria-label={getLabel(id) + " öffnen"}
                    aria-current={activePin === id ? "location" : undefined}
                    aria-haspopup="dialog"
                    aria-expanded={openFolderId === id}
                    title={getLabel(id)}
                    onClick={(event) => {
                      const box = event.currentTarget.getBoundingClientRect();
                      const style =
                        event.currentTarget.closest<HTMLElement>(
                          ".alo-mobile-shell",
                        )?.style;
                      style?.setProperty(
                        "--folder-x",
                        box.left + box.width / 2 + "px",
                      );
                      style?.setProperty(
                        "--folder-y",
                        box.top + box.height / 2 + "px",
                      );
                      feedbackTap();
                      setOpenFolderId(id);
                    }}
                  >
                    <FolderPicture apps={appsIn(id)} />
                    <span className="alo-dock-label" aria-hidden="true">
                      {getLabel(id)}
                    </span>
                  </button>
                )}
                {library && editing && (
                  <button
                    className="alo-dock-grab"
                    type="button"
                    aria-label={getLabel(id) + " im Dock ziehen"}
                    onPointerDown={(e) => grab(e, id)}
                    onPointerMove={move}
                    onPointerUp={release}
                    onPointerCancel={cancelDrag}
                    onLostPointerCapture={cancelDrag}
                  >
                    <GripVertical aria-hidden="true" />
                  </button>
                )}
              </div>
              {i === aloDockLibraryAfterIndex(pins) && libraryLink}
            </Fragment>
          );
        })}
      </nav>
      {openFolder && (
        <dialog
          ref={folderDialog}
          className="alo-folder-dialog"
          aria-labelledby="alo-open-folder-title"
          onClose={() => setOpenFolderId(null)}
        >
          <header>
            <h2 id="alo-open-folder-title">{openFolder.label}</h2>
            <button
              type="button"
              aria-label="Ordner schließen"
              onClick={() => folderDialog.current?.close()}
            >
              <X aria-hidden="true" />
            </button>
          </header>
          <ul>
            {openFolder.apps.map((id) => {
              const app = byId.get(id);
              return (
                app && (
                  <li key={id}>
                    <a
                      href={app.href}
                      {...externalAppAttributes(app)}
                      onClick={(event) => {
                        openApp(event);
                        folderDialog.current?.close();
                      }}
                    >
                      <AppPicture app={app} />
                      <span>{app.label}</span>
                    </a>
                  </li>
                )
              );
            })}
          </ul>
        </dialog>
      )}
      <p className="alo-shell-notice" role="status">
        {notice}
      </p>
    </div>
  );
}
