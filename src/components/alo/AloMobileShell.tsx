import { useQuickMenu } from "./AloQuickMenu";
import { MiraMark } from "@/components/mira/MiraMark";
import { MiraSelection } from "@/components/mira/MiraSelection";
import { AloToolHost } from "@/components/tools/AloToolHost";
import { PullToRefresh } from "./PullToRefresh";
import { AloDay } from "./AloDay";
import { AloIsland } from "./AloIsland";
import { openControlCenter } from "@/lib/island-events";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  CodeXml,
  ListChecks,
  Dumbbell,
  Gamepad2,
  Globe,
  Goal,
  GraduationCap,
  Grid2X2,
  GripVertical,
  Laptop,
  LayoutDashboard,
  Lock,
  Mail,
  MessageCircle,
  Newspaper,
  PanelBottom,
  PersonStanding,
  Plus,
  Radar,
  Search,
  Settings2,
  SlidersHorizontal,
  ShieldCheck,
  Store,
  Target,
  TreePalm,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { ALARM_SETTINGS_EVENT, readSavedAlarmSettings, type AlarmSettings } from "@/lib/alarm";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { recentApps, visibleShortcuts } from "@/lib/alo-day";
import { browserGta6Storage } from "@/lib/gta6-progress";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { spotlightAnswer } from "@/lib/spotlight-answer";
import { InstantAnswer } from "./SpotlightInstantAnswer";
import {
  DOCK_ACCOUNT_APP_IDS,
  DOCK_ACCOUNT_LOCAL_CHANGE,
  DOCK_ACCOUNT_RESTORED,
  validDockAccountSnapshot,
  type DockAccountSnapshot,
} from "@/lib/dock-account-snapshot";
import {
  clearNewsLocalDock,
  readNewsLocalDock,
  usesLocalOnlyDockApps,
  writeNewsLocalDock,
} from "@/lib/news-local-dock";
import { saveAccountPreference, setDockEditingActive } from "@/lib/account-preferences-sync";
import { DockAccountCloudStatus } from "./DockAccountCloudStatus";
import { NewsDockAccountPanel } from "./NewsDockAccountPanel";
import { NEWS_DOCK_V2_ENABLED } from "@/lib/news-dock-account-sync";
import { getAdminAreaAccessStatus } from "@/lib/admin.functions";
import { resolveLibraryAdminAccess, type AdminAccessStatus } from "@/lib/admin-access-status";
import { HOME_OTHER_AREAS } from "@/lib/home-app-menus";
import {
  ALO_LIBRARY_QUERY_LIMIT,
  libraryQueryStorage,
  filterLibraryAppsByQuery,
  matchesLibraryQuery,
  readLibraryQuery,
  saveLibraryQuery,
} from "@/lib/alo-library-search";
import { aloAppSection, filterAloAppsForAccess, groupAloApps } from "@/lib/alo-app-sections";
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
  meltDockPins,
} from "@/lib/alo-dock-folders";
import { AloDockFolderEditor } from "./AloDockFolderEditor";
import { useDockMelt } from "./dock-melt";
import { createDockRevision } from "./dock-melt-controller";
import { offerUndo } from "@/lib/undo";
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
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import "@/alo-mobile-shell.css";
import "@/alo-dock-folders.css";
import "@/alo-motion.css";
import "@/alo-interaction.css";
import { useAloAppLink } from "@/hooks/useAloAppLink";
import { AloDockGlider } from "./AloDockGlider";
import { AppIcon } from "./AppIcon";
import "@/alo-library-polish.css";
import "./app-library.css";

type App = {
  id: string;
  label: string;
  href: string;
  Icon: LucideIcon | typeof MiraMark;
  description?: string;
  external?: true;
  adminOnly?: boolean;
};
function DockAppIcon({ app }: { app: App }) {
  return app.id === "mira" ? <MiraMark /> : <app.Icon aria-hidden="true" />;
}

/** The picture of an app wherever it stands for itself: library, folders, dock editor. */
function AppPicture({ app }: { app: App }) {
  return <AppIcon id={app.id} Icon={app.Icon} />;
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
  { id: "mira", label: "Mira", href: "/ai", Icon: MiraMark },
  { id: "nexus", label: "Nexus", href: "/chat", Icon: MessageCircle },
  {
    id: "neonhain-city-drive",
    label: "Neonhain",
    href: "/games?game=neonhain-city-drive",
    Icon: CarFront,
    description: "Neonhain Vector",
  },
  { id: "training", label: "Training", href: "/training", Icon: Dumbbell },
  { id: "exercises", label: "Übungen", href: "/exercises", Icon: PersonStanding },
  { id: "gta6", label: "GTA VI Hub", href: "/gta6", Icon: TreePalm },
  {
    id: "sport",
    label: "Alo Sports",
    href: "/sports",
    Icon: Goal,
    description: "Fußball, Spieltage und Tabelle",
  },
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    Icon: LayoutDashboard,
    description: "Widgets, Tageswerte und Aufgaben",
  },
  { id: "marketplace", label: "Marketplace", href: "/marketplace", Icon: Store },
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
  {
    id: "mira-agent",
    label: "Agent",
    href: "/mira-agent",
    Icon: ListChecks,
    description: "Mira erledigt Aufträge für dich",
  },
  {
    id: "alo-code",
    label: "Alo Code",
    href: "/alo-code",
    Icon: CodeXml,
    description: "Programmier-Agent für dein GitHub",
  },
  { id: "postfach", label: "Postfach", href: "/postfach", Icon: Mail },
  {
    id: "news",
    label: "Alo News",
    href: "/news",
    Icon: Newspaper,
    description: "Neuigkeiten, Nachrichten, Updates, Events und Mira-Recherche",
  },
  { id: "settings", label: "Einstellungen", href: "/profile", Icon: Settings2 },
  ...HOME_OTHER_AREAS.map(({ to, label, icon, description }) => ({
    id: to.slice(1),
    href: to,
    label,
    Icon: icon,
    description,
  })),
];
/** Pages where the conversation and the dock share the visible height. */
const CHATS_WITH_MIRA = new Set(["/ai", "/mira-agent", "/alo-code"]);
const byId = new Map(apps.map((app) => [app.id, app]));
const allowed = new Set(byId.keys());
const accountAllowed = new Set<string>(DOCK_ACCOUNT_APP_IDS);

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
  const [dockEpoch] = useState(getAloOwnerEpoch);
  const [dockRevision] = useState(createDockRevision);
  const [dockVersion, setDockVersion] = useState(0);
  const invalidateDock = useCallback(() => {
    const revision = dockRevision.bump();
    setDockVersion(revision);
    return revision;
  }, [dockRevision]);
  const mountedDock = useRef(false);
  useLayoutEffect(() => {
    mountedDock.current = true;
    return () => {
      mountedDock.current = false;
    };
  }, []);
  const ownsDock = () =>
    mountedDock.current && getAloOwner() === userId && getAloOwnerEpoch() === dockEpoch;
  const [initialLocalDock] = useState(() => readNewsLocalDock(userId, dockEpoch));
  const [localOnlyDock, setLocalOnlyDock] = useState(Boolean(initialLocalDock));
  const [confirmLocalDiscard, setConfirmLocalDiscard] = useState(false);
  const [baseLayout, setBaseLayout] = useState<AloDockLayout>(() =>
    initialLocalDock
      ? { pins: initialLocalDock.pins, folders: initialLocalDock.folders }
      : readAloDockReleaseState(storage, accountAllowed).layout,
  );
  const [profiles, setProfiles] = useState(
    () => initialLocalDock?.profiles ?? readDockProfiles(storage, baseLayout, accountAllowed),
  );
  const [viewport, setViewport] = useState<DockViewport>("phone");
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => {
      invalidateDock();
      setViewport(query.matches ? "wide" : "phone");
      setReplacement(null);
      setOpenFolderId(null);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [invalidateDock]);
  const layout = useMemo(
    () => resolveDockLayout(baseLayout, profiles, viewport, allowed),
    [baseLayout, profiles, viewport],
  );
  const { pins, folders } = layout;
  useEffect(() => {
    if (initialLocalDock) return;
    const migrated = migrateAloDockDefaults(storage, accountAllowed);
    if (migrated) {
      invalidateDock();
      setBaseLayout(migrated);
    }
  }, [storage, initialLocalDock, invalidateDock]);
  const openApp = useAloAppLink();
  const router = useRouter();
  /** Where a tap is leading: the marker moves at once, while the page is still loading. */
  const target = useRouterState({ select: (state) => state.location.pathname });
  const headingToLibrary = target === "/areas";
  const activePin = headingToLibrary ? null : activeAloDockPin(target, apps, pins, folders);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const folderDialog = useRef<HTMLDialogElement>(null);
  const openFolder = folders.find((folder) => folder.id === openFolderId);
  const pinAllowed = new Set([...allowed, ...folders.map((folder) => folder.id)]);
  const getLabel = (id: string) =>
    byId.get(id)?.label ?? folders.find((folder) => folder.id === id)?.label ?? "";
  const [filter, setFilter] = useState(() => readLibraryQuery(libraryQueryStorage(), userId));
  const [searchOwnerEpoch] = useState(getAloOwnerEpoch);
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
    setDockEditingActive(userId, library && editing);
    return () => setDockEditingActive(userId, false);
  }, [userId, library, editing]);

  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== dockEpoch) return;
      const personal = readNewsLocalDock(userId, dockEpoch);
      if (personal) {
        invalidateDock();
        setBaseLayout({ pins: personal.pins, folders: personal.folders });
        setProfiles(personal.profiles);
        setLocalOnlyDock(true);
      } else if (!localOnlyDock) {
        invalidateDock();
        const next = readAloDockReleaseState(storage, accountAllowed).layout;
        setBaseLayout(next);
        setProfiles(readDockProfiles(storage, next, accountAllowed));
      }
      setReplacement(null);
      setOpenFolderId(null);
    };
    window.addEventListener(DOCK_ACCOUNT_RESTORED, refresh);
    return () => window.removeEventListener(DOCK_ACCOUNT_RESTORED, refresh);
  }, [userId, storage, dockEpoch, localOnlyDock, invalidateDock]);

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

  function persist(nextBase: AloDockLayout, nextProfiles: DockProfiles, label: string) {
    if (!ownsDock()) return null;
    const revision = invalidateDock();
    setBaseLayout(nextBase);
    setProfiles(nextProfiles);
    const snapshot = { ...nextBase, profiles: nextProfiles };
    if (localOnlyDock || usesLocalOnlyDockApps(snapshot)) {
      setLocalOnlyDock(true);
      const saved = writeNewsLocalDock(userId, dockEpoch, snapshot);
      setNotice(label + (saved ? " Nur auf diesem Gerät." : " Nur für diese Sitzung."));
      return revision;
    }
    try {
      const json = serializeDockWithProfiles(nextBase, nextProfiles);
      storage?.setItem(ALO_DOCK_FOLDERS_KEY, json);
      if (storage?.getItem(ALO_DOCK_FOLDERS_KEY) !== json) throw new Error();
      try {
        window.dispatchEvent(
          new CustomEvent(DOCK_ACCOUNT_LOCAL_CHANGE, { detail: { owner: userId } }),
        );
      } catch {
        /* local write succeeded */
      }
      setNotice(label);
    } catch {
      setNotice(label + " Nur für diese Sitzung.");
    }
    return revision;
  }

  function applyNewsAccountDock(snapshot: DockAccountSnapshot) {
    if (!ownsDock() || !writeNewsLocalDock(userId, dockEpoch, snapshot)) return false;
    invalidateDock();
    setBaseLayout({ pins: snapshot.pins, folders: snapshot.folders });
    setProfiles(snapshot.profiles);
    setLocalOnlyDock(true);
    setNotice("Neue Konto-Anordnung auf diesem Gerät übernommen.");
    return true;
  }

  function returnToAccountDock(copyLocal: boolean) {
    if (!ownsDock()) return;
    const snapshot = { ...baseLayout, profiles };
    if (
      copyLocal &&
      (!validDockAccountSnapshot(snapshot) ||
        !saveAccountPreference(userId, "dock-layout", snapshot))
    ) {
      setNotice("Anordnung konnte nicht zum Konto übernommen werden.");
      return;
    }
    if (!clearNewsLocalDock(userId, dockEpoch)) {
      setNotice("Lokale News-Anordnung konnte nicht sicher entfernt werden.");
      return;
    }
    const next = readAloDockReleaseState(storage, accountAllowed).layout;
    invalidateDock();
    setBaseLayout(next);
    setProfiles(readDockProfiles(storage, next, accountAllowed));
    setLocalOnlyDock(false);
    setConfirmLocalDiscard(false);
    setReplacement(null);
    setOpenFolderId(null);
    setNotice(
      copyLocal
        ? "Anordnung für das Konto-Dock übernommen."
        : "Bisheriges Konto-Dock wieder aktiv.",
    );
  }

  function save(next: AloDockLayout, label: string) {
    const updated = updateDockLayout(baseLayout, profiles, viewport, next, allowed);
    return persist(updated.base, updated.profiles, label);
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
        setNotice("Dock ist voll. Entferne zuerst einen Eintrag unter Dock bearbeiten.");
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
    save({ ...layout, pins: next }, getLabel(currentReplacement.incoming) + " ist im Dock.");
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
      sanitizeAloDockLayout({ folders: nextFolders, pins: canPin ? [...pins, id] : pins }, allowed),
      canPin
        ? "Ordner im Dock gespeichert."
        : draft.id
          ? "Ordner gespeichert."
          : "Ordner gespeichert. Im Dock ist noch kein Platz.",
    );
  }

  const meltable = useDockMelt(
    JSON.stringify([
      userId,
      dockEpoch,
      dockVersion,
      library,
      editing,
      pathname,
      viewport,
      !!currentReplacement,
    ]),
    () =>
      ownsDock() && library && editing && !currentReplacement && dockRevision.matches(dockVersion),
    (from, onto) => meltDockPins(layout, from, onto, getLabel) !== null,
    (from, onto) => {
      const next = meltDockPins(layout, from, onto, getLabel);
      if (!next) return;
      const before = [baseLayout, profiles] as const;
      if (!ownsDock() || !dockRevision.matches(dockVersion)) return;
      const revision = save(next, "Zusammen in einem Ordner.");
      if (revision === null) return;
      offerUndo("Zusammen in einem Ordner.", () => {
        if (!ownsDock()) return;
        if (!dockRevision.matches(revision)) {
          setNotice("Das Dock hat sich seitdem geändert.");
          return;
        }
        persist(...before, "Wieder einzeln im Dock.");
      });
    },
  );

  function grab(e: PointerEvent<HTMLButtonElement>, id: string) {
    if (e.button !== 0 || !e.isPrimary) return;
    setDockEditingActive(userId, true);
    drag.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, active: false };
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
      if (value != null) place(state.id, value === "" ? pins.length : Number(value));
      else setNotice("Ziehe die App bis in das Dock.");
    } else if (library && !pins.includes(state.id)) {
      place(state.id, pins.length);
    }
    drag.current = null;
    setDragged(null);
    if (!library || !editing) setDockEditingActive(userId, false);
  }
  function cancelDrag() {
    drag.current = null;
    setDragged(null);
    if (!library || !editing) setDockEditingActive(userId, false);
  }
  const libraryAnswer =
    !editing && filter.trim() && getAloOwner() === userId && getAloOwnerEpoch() === searchOwnerEpoch
      ? spotlightAnswer(filter)
      : null;
  const openSpotlight = () => {
    if (getAloOwner() !== userId || getAloOwnerEpoch() !== searchOwnerEpoch) return;
    window.dispatchEvent(
      new CustomEvent("alo-open-spotlight", {
        detail: { userId, epoch: searchOwnerEpoch, query: filter },
      }),
    );
  };

  const libraryAccess = resolveLibraryAdminAccess(userId, adminAccess);
  const canSeeAdmin = library && libraryAccess === "granted";
  const visible = filterLibraryAppsByQuery(
    filterAloAppsForAccess(apps, canSeeAdmin),
    filter,
    ({ id }) => aloAppSection(id).label,
  );
  const sections = groupAloApps(visible.filter((app) => !app.adminOnly));
  const adminApps = visible.filter((app) => app.adminOnly);
  const showAdmin =
    canSeeAdmin && matchesLibraryQuery(filter, "Admin", "Alo Verwaltung Adminzugriffe");
  const showLeitstelle =
    canSeeAdmin && matchesLibraryQuery(filter, "Alo Leitstelle", "Admin Agenten Projekt Aufgaben");

  const noMatchingApps = visible.length === 0 && !showAdmin && !showLeitstelle;

  /** Arranging the dock adds a sign to every app; otherwise a tile only opens it. */
  const libraryTile = (app: App) => (
    <article
      key={app.id}
      className="alo-shell-tile"
      data-pinned={pins.includes(app.id) || undefined}
    >
      <a href={app.href} onClick={openApp} title={app.description} {...externalAppAttributes(app)}>
        <AppPicture app={app} />
        <span>
          {app.label}
          {app.external && <small>{app.description}</small>}
          {app.id === "alarm" && savedAlarm?.enabled && <small>{savedAlarm.time} Uhr</small>}
        </span>
      </a>
      {editing && (
        <button
          type="button"
          aria-label={
            pins.includes(app.id)
              ? app.label + " ist bereits im Dock; zum Verschieben ziehen"
              : pins.length >= ALO_DOCK_LIMIT
                ? "Dock-Platz für " + app.label + " auswählen"
                : app.label + " ins Dock ziehen oder hinzufügen"
          }
          onPointerDown={(e) => grab(e, app.id)}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={cancelDrag}
          onLostPointerCapture={cancelDrag}
          onClick={(e) => {
            const touchTap = (e.nativeEvent as globalThis.PointerEvent).pointerType === "touch";
            if (pins.includes(app.id)) {
              if (e.detail === 0 || touchTap) setNotice(app.label + " ist bereits im Dock.");
              return;
            }
            if (e.detail === 0) place(app.id, pins.length);
          }}
        >
          {pins.includes(app.id) ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
        </button>
      )}
    </article>
  );

  const appsIn = (id: string) => {
    const app = byId.get(id);
    if (app) return [app];
    const inside = folders.find((folder) => folder.id === id)?.apps ?? [];
    return inside.flatMap((one) => byId.get(one) ?? []);
  };
  const pinPicture = (id: string) =>
    byId.has(id) ? <AppPicture app={byId.get(id)!} /> : <FolderPicture apps={appsIn(id)} />;

  const quick = useQuickMenu(userId, pathname, (close) => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(scopedStorageKey("alo-recent-apps", userId));
    } catch {
      // Without storage there is simply no list of the last apps.
    }
    const recent = visibleShortcuts(apps, recentApps(saved)).filter(
      ({ href, external, adminOnly }) => href !== pathname && !external && !adminOnly,
    );
    return (
      <>
        <div className="alo-actions">
          <button
            type="button"
            aria-label="Kontrollzentrum"
            onClick={() => {
              close();
              openControlCenter();
            }}
          >
            <span aria-hidden="true">
              <SlidersHorizontal />
            </span>
            <span>
              <strong>Kontrollzentrum</strong>
              <small>Was gerade läuft, Spaces und Darstellung</small>
            </span>
            <ChevronRight aria-hidden="true" />
          </button>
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
    </Link>
  );

  return (
    <div
      className="alo-mobile-shell"
      data-alo-library={library || undefined}
      data-alo-library-editing={library && editing ? true : undefined}
      data-alo-nexus={pathname === "/chat" || undefined}
      data-alo-mira={CHATS_WITH_MIRA.has(pathname) || undefined}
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
      <AloIsland userId={userId} pathname={pathname} />
      <MiraSelection userId={userId} />
      <AloToolHost userId={userId} />
      <PullToRefresh />
      {!library && (
        <AloDay key={userId} userId={userId} pathname={pathname} apps={apps} show={false} />
      )}
      {library ? (
        <AloErrorBoundary section="App-Bibliothek">
          <main className="alo-shell-library" aria-labelledby="alo-shell-library-title">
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
              {!editing && (
                <p
                  className={
                    notice
                      ? "my-2 break-words rounded-xl bg-secondary px-3 py-1.5 text-sm text-foreground"
                      : undefined
                  }
                  role="status"
                >
                  {notice}
                </p>
              )}
              {!editing && (
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                  aria-label="Überall suchen"
                  onClick={(event) => {
                    if (getAloOwner() !== userId) return;
                    event.currentTarget.focus();
                    openSpotlight();
                  }}
                >
                  <Search size={18} aria-hidden="true" />
                  <span>Überall suchen</span>
                </button>
              )}
              {libraryAnswer && (
                <div className="px-1">
                  <InstantAnswer
                    key={libraryAnswer.input}
                    answer={libraryAnswer}
                    userId={userId}
                    epoch={searchOwnerEpoch}
                  />
                </div>
              )}
              <AloDay
                key={userId}
                userId={userId}
                pathname={pathname}
                apps={apps}
                show={!filter && !editing}
                picture={(id) => <AppPicture app={byId.get(id)!} />}
              >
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
                        {section.label}
                      </h2>
                      <div className="alo-shell-grid">
                        {section.apps.map((app) => libraryTile(app))}
                      </div>
                    </section>
                  ))}
                  {(showAdmin || showLeitstelle || adminApps.length > 0) && (
                    <section
                      aria-labelledby="alo-library-section-admin"
                      className="alo-shell-group"
                    >
                      <h2 id="alo-library-section-admin" className="alo-shell-group-heading">
                        <Lock aria-hidden="true" /> Nur für Admins
                      </h2>
                      <div className="alo-shell-grid">
                        {showAdmin && (
                          <article className="alo-shell-tile">
                            <a href="/admin" onClick={openApp}>
                              <AppIcon id="admin" Icon={ShieldCheck} />
                              <span>Verwaltung</span>
                            </a>
                          </article>
                        )}
                        {showLeitstelle && (
                          <article className="alo-shell-tile">
                            <a href="/admin#admin-leitstelle-title" onClick={openApp}>
                              <AppIcon id="admin-leitstelle" Icon={Radar} />
                              <span>Leitstelle</span>
                            </a>
                          </article>
                        )}
                        {adminApps.map((app) => libraryTile(app))}
                      </div>
                    </section>
                  )}
                  {noMatchingApps && !libraryAnswer && (
                    <div className="space-y-2">
                      <p role="status">
                        {libraryAccess === "pending"
                          ? "Weitere Apps werden geprüft …"
                          : libraryAccess === "unavailable"
                            ? "Keine passenden Apps in den verfügbaren Ergebnissen."
                            : "Keine passende App gefunden."}
                      </p>
                      {!editing && filter.trim() && (
                        <button
                          type="button"
                          className="alo-btn min-h-11"
                          onClick={(event) => {
                            event.currentTarget.focus();
                            openSpotlight();
                          }}
                        >
                          Mit dieser Eingabe überall suchen
                        </button>
                      )}
                    </div>
                  )}
                </nav>
              </AloDay>
              {libraryAccess === "unavailable" && (
                <div className="alo-shell-hint">
                  <p role="status">Weitere Apps konnten nicht geprüft werden.</p>
                  <button type="button" onClick={retryAdminAccess}>
                    Erneut prüfen
                  </button>
                </div>
              )}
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
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing && !editing) {
                    event.preventDefault();
                    openSpotlight();
                  }
                }}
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
                Bearbeiten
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
          <p
            className={
              notice
                ? "my-2 break-words rounded-xl bg-secondary px-3 py-1.5 text-sm text-foreground"
                : undefined
            }
            role="status"
          >
            {notice}
          </p>
          {!currentReplacement &&
            (localOnlyDock ? (
              <section
                className="rounded-xl border border-border p-3 text-xs"
                aria-label="Dock-Kontoabgleich"
              >
                <p role="status">
                  Diese separate Dock-Anordnung bleibt auf diesem Gerät. Dein bisheriges Konto-Dock
                  bleibt erhalten. Alo News ist im bisherigen Konto-Dock nicht verfügbar.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!usesLocalOnlyDockApps({ ...baseLayout, profiles }) && (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-border px-3"
                      onClick={() => returnToAccountDock(true)}
                    >
                      Diese Anordnung im Konto verwenden
                    </button>
                  )}
                  {confirmLocalDiscard ? (
                    <>
                      <button
                        type="button"
                        className="min-h-11 rounded-xl border border-border px-3"
                        onClick={() => returnToAccountDock(false)}
                      >
                        Lokale Anordnung verwerfen und Konto-Dock nutzen
                      </button>
                      <button
                        type="button"
                        className="min-h-11 rounded-xl px-3"
                        onClick={() => setConfirmLocalDiscard(false)}
                      >
                        Nicht verwerfen
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-border px-3"
                      onClick={() => setConfirmLocalDiscard(true)}
                    >
                      Bisheriges Konto-Dock wieder nutzen
                    </button>
                  )}
                </div>
              </section>
            ) : (
              <DockAccountCloudStatus owner={userId} />
            ))}
          {!currentReplacement && (localOnlyDock || NEWS_DOCK_V2_ENABLED) && (
            <NewsDockAccountPanel
              key={JSON.stringify([userId, dockEpoch, baseLayout, profiles])}
              owner={userId}
              local={{ ...baseLayout, profiles }}
              apply={applyNewsAccountDock}
            />
          )}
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
              {pins.length === 0 && <p>Das Dock ist leer. Wähle eine App aus der Bibliothek.</p>}
              {pins.length > 0 && (
                <ol>
                  {pins.map((id, i) => (
                    <li key={id}>
                      <i className="alo-melt" {...meltable(id)}>
                        {pinPicture(id)}
                      </i>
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
              {pins.length > 1 && (
                <p className="alo-shell-edit-tip">
                  Zieh ein Symbol auf ein anderes, und beide werden ein Ordner.
                </p>
              )}
              <details className="alo-shell-edit-more">
                <summary>Ordner, Profile und Standard</summary>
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
                    save({ ...layout, pins: profilePins }, "Dock-Profil angewendet.");
                  }}
                />
                <button
                  type="button"
                  className="alo-shell-edit-text"
                  onClick={() =>
                    save(
                      sanitizeAloDockLayout({ ...layout, pins: [...ALO_DOCK_DEFAULTS] }, allowed),
                      "Standard-Dock wiederhergestellt. Deine Ordner bleiben erhalten.",
                    )
                  }
                >
                  Standard-Dock wiederherstellen
                </button>
              </details>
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
        <AloDockGlider current={headingToLibrary ? "library" : activePin} pins={pins} />
        {dragged && <span className="alo-shell-drop-label">{getLabel(dragged)} hier ablegen</span>}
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
                        event.currentTarget.closest<HTMLElement>(".alo-mobile-shell")?.style;
                      style?.setProperty("--folder-x", box.left + box.width / 2 + "px");
                      style?.setProperty("--folder-y", box.top + box.height / 2 + "px");
                      setOpenFolderId(id);
                    }}
                  >
                    <FolderPicture apps={appsIn(id)} />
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
      {!library && (
        <p className="alo-shell-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
