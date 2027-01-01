import { MiraMark } from "@/components/mira/MiraMark";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  Activity,
  Car,
  CodeXml,
  HeartPulse,
  History,
  House,
  ListChecks,
  Map,
  MessageCircle,
  MessageCircleDashed,
  MessageSquarePlus,
  MonitorSmartphone,
  Moon,
  Newspaper,
  PanelLeftClose,
  Percent,
  Plus,
  Search,
  Settings2,
  Trophy,
  Watch,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAloAppLink } from "@/hooks/useAloAppLink";
import { isAloSidebarLinkCurrent } from "@/lib/alo-page-sidebar-navigation";
import "@/alo-page-sidebar.css";

export type AloPageSection = "mira" | "nexus" | "health" | "gta6" | "settings";

/** Pages of the Mira area without a chat, so its commands would do nothing there. */
const miraPages = new Set(["/mira-devices", "/mira-agent", "/alo-code"]);

type AloSidebarCommand =
  | "mira-new-chat"
  | "mira-temporary-chat"
  | "mira-view-chat"
  | "mira-view-history"
  | "mira-view-tasks"
  | "mira-open-settings"
  | "nexus-open-list"
  | "nexus-new-room"
  | "nexus-new-dm"
  | "nexus-open-search"
  | "nexus-export-current";

export type AloPageSidebarCommands = Partial<Record<AloSidebarCommand, () => void>>;
/** A saved chat that can be opened straight from the menu. */
export type AloPageSidebarRecent = {
  id: string;
  title: string;
  current: boolean;
  open: () => void;
};
type SidebarCommandRegistration = (
  commands: AloPageSidebarCommands,
  activeItem?: string,
  recent?: AloPageSidebarRecent[],
) => void;

const SidebarCommandContext = createContext<SidebarCommandRegistration | null>(null);

export function useAloPageSidebarCommands(
  commands: AloPageSidebarCommands,
  activeItem?: string,
  recent?: AloPageSidebarRecent[],
) {
  const register = useContext(SidebarCommandContext);
  useEffect(() => {
    if (!register) return;
    register(commands, activeItem, recent);
    return () => register({}, undefined);
  }, [register, commands, activeItem, recent]);
}

type MenuEntry = {
  id: string;
  label: string;
  Icon: LucideIcon | typeof MiraMark;
} & ({ command: AloSidebarCommand; href?: never } | { href: string; command?: never });

type AppMenu = {
  name: string;
  subtitle: string;
  groupLabel: string;
  Icon: LucideIcon | typeof MiraMark;
  items: MenuEntry[];
  /** Follows the saved chats of this app, so the way to all of them sits right below. */
  history?: MenuEntry;
  more?: MenuEntry[];
  quickActions: MenuEntry[];
};

const appMenus: Record<AloPageSection, AppMenu> = {
  mira: {
    name: "Mira",
    subtitle: "Alo · KI für Alltag und Ideen",
    groupLabel: "Bereiche",
    Icon: MiraMark,
    quickActions: [
      { id: "mira-new-chat", label: "Neuer Chat", Icon: Plus, command: "mira-new-chat" },
      {
        id: "mira-temporary-chat",
        label: "Temporärer Chat",
        Icon: MessageCircleDashed,
        command: "mira-temporary-chat",
      },
    ],
    items: [
      {
        id: "mira-view-chat",
        label: "Mira-Chat",
        Icon: MessageCircle,
        command: "mira-view-chat",
      },
      {
        id: "mira-view-agent",
        label: "Agent",
        Icon: ListChecks,
        href: "/mira-agent",
      },
      {
        id: "mira-view-code",
        label: "Alo Code",
        Icon: CodeXml,
        href: "/alo-code",
      },
      {
        id: "mira-view-devices",
        label: "Geräte",
        Icon: MonitorSmartphone,
        href: "/mira-devices",
      },
    ],
    history: {
      id: "mira-view-history",
      label: "Gesprächsverlauf",
      Icon: History,
      command: "mira-view-history",
    },
    more: [
      {
        id: "mira-view-tasks",
        label: "Aufgaben & Beispiele",
        Icon: MessageSquarePlus,
        command: "mira-view-tasks",
      },
      {
        id: "mira-open-settings",
        label: "Mira-Einstellungen",
        Icon: Settings2,
        command: "mira-open-settings",
      },
    ],
  },
  gta6: {
    name: "GTA VI Hub",
    subtitle: "Alo · Inoffizielles Fan-Dashboard für GTA VI",
    groupLabel: "GTA VI",
    Icon: Car,
    quickActions: [],
    items: [
      { id: "gta6-home", label: "Start", Icon: House, href: "/gta6" },
      { id: "gta6-missions", label: "Story", Icon: ListChecks, href: "/gta6#missions" },
      { id: "gta6-collections", label: "100 %", Icon: Percent, href: "/gta6#collections" },
      { id: "gta6-trophies", label: "Trophäen", Icon: Trophy, href: "/gta6#trophies" },
      { id: "gta6-garage", label: "Garage", Icon: Car, href: "/gta6#garage" },
      { id: "gta6-map", label: "Karte", Icon: Map, href: "/gta6#map" },
      { id: "gta6-news", label: "Infos", Icon: Newspaper, href: "/gta6#news" },
      { id: "gta6-apps-mira", label: "Mira", Icon: MiraMark, href: "/ai#gta" },
      { id: "gta6-apps-nexus", label: "Nexus Chat", Icon: MessageCircle, href: "/chat" },
      { id: "gta6-apps-health", label: "Alo Health", Icon: HeartPulse, href: "/health" },
    ],
  },
  nexus: {
    name: "Nexus",
    subtitle: "Alo · Räume und Freunde",
    groupLabel: "Nexus Chat",
    Icon: MessageCircle,
    quickActions: [
      {
        id: "nexus-new-room",
        label: "Neuer Raum",
        Icon: MessageSquarePlus,
        command: "nexus-new-room",
      },
      { id: "nexus-new-dm", label: "Neue Direktnachricht", Icon: Plus, command: "nexus-new-dm" },
    ],
    items: [
      {
        id: "nexus-open-list",
        label: "Chats & Räume",
        Icon: MessageCircle,
        command: "nexus-open-list",
      },
      {
        id: "nexus-open-search",
        label: "Nachrichten suchen",
        Icon: Search,
        command: "nexus-open-search",
      },
      {
        id: "nexus-export-current",
        label: "Aktiven Chat exportieren",
        Icon: Activity,
        command: "nexus-export-current",
      },
    ],
  },
  health: {
    name: "Alo Health",
    subtitle: "Aktivität, Schlaf und Wohlbefinden",
    groupLabel: "Gesundheitsbereiche",
    Icon: HeartPulse,
    quickActions: [
      { id: "health-entry", label: "Werte erfassen", Icon: Plus, href: "#health-entry" },
      {
        id: "health-connect",
        label: "Datenquelle verbinden",
        Icon: Watch,
        href: "#health-sources",
      },
    ],
    items: [
      { id: "health-today", label: "Heute", Icon: HeartPulse, href: "#health-today" },
      { id: "health-activity", label: "Aktivität", Icon: Activity, href: "#health-activity" },
      { id: "health-sleep", label: "Schlaf & Erholung", Icon: Moon, href: "#health-sleep" },
      { id: "health-sources", label: "Datenquellen", Icon: Watch, href: "#health-sources" },
    ],
  },
  settings: {
    name: "Alo",
    subtitle: "Persönliche Einstellungen",
    groupLabel: "Einstellungen & Apps",
    Icon: Settings2,
    quickActions: [
      { id: "settings-quick-apps", label: "Apps öffnen", Icon: Activity, href: "/settings/apps" },
    ],
    items: [
      { id: "settings-home", label: "Einstellungen", Icon: Settings2, href: "/profile" },
      { id: "settings-apps", label: "Apps", Icon: Activity, href: "/settings/apps" },
      { id: "settings-mira", label: "Mira", Icon: MiraMark, href: "/ai" },
      { id: "settings-nexus", label: "Nexus Chat", Icon: MessageCircle, href: "/chat" },
      { id: "settings-health", label: "Alo Health", Icon: HeartPulse, href: "/health" },
    ],
  },
};

type AloPageSidebarProps = {
  active: AloPageSection;
  children: ReactNode;
};

export function AloPageSidebar({ active, children }: AloPageSidebarProps) {
  const [activeItem, setActiveItem] = useState<string>();
  const [recent, setRecent] = useState<AloPageSidebarRecent[]>();
  const commandsRef = useRef<AloPageSidebarCommands>({});
  const registerCommands = useCallback<SidebarCommandRegistration>((commands, selected, chats) => {
    commandsRef.current = commands;
    setActiveItem(selected);
    setRecent(chats);
  }, []);

  return (
    <SidebarCommandContext.Provider value={registerCommands}>
      <SidebarProvider
        defaultOpen={false}
        className="alo-page-sidebar-provider"
        style={{ "--sidebar-width": "clamp(13.5rem, 20vw, 17rem)" } as CSSProperties}
      >
        <AloPageMenu
          active={active}
          activeItem={activeItem}
          recent={recent}
          commandsRef={commandsRef}
        />
        <div className="alo-page-sidebar-content">{children}</div>
      </SidebarProvider>
    </SidebarCommandContext.Provider>
  );
}

function AloPageMenu({
  active,
  activeItem,
  recent = [],
  commandsRef,
}: {
  active: AloPageSection;
  activeItem?: string;
  recent?: AloPageSidebarRecent[];
  commandsRef: { current: AloPageSidebarCommands };
}) {
  const { setOpenMobile, setOpen, open, isMobile } = useSidebar();
  const openApp = useAloAppLink();
  const currentPathname = useRouterState({ select: (state) => state.location.pathname });
  const currentHash = useRouterState({ select: (state) => state.location.hash });
  const menu: AppMenu =
    active === "mira" && miraPages.has(currentPathname)
      ? {
          ...appMenus.mira,
          quickActions: [],
          history: undefined,
          more: undefined,
          items: [
            { id: "mira-view-chat", label: "Mira-Chat", Icon: MessageCircle, href: "/ai" },
            ...appMenus.mira.items.filter((item) => item.href && miraPages.has(item.href)),
          ],
        }
      : appMenus[active];

  const navRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);

  // Only one of the two buttons shows at a time, so the keyboard moves along with it.
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (isMobile) return;
    const trigger = document.querySelector<HTMLElement>(".studio-desktop-sidebar-toggle");
    const focused = document.activeElement;
    if (open && focused === trigger) closeRef.current?.focus({ preventScroll: true });
    else if (!open && navRef.current?.contains(focused)) trigger?.focus({ preventScroll: true });
  }, [open, isMobile]);

  const runCommand = useCallback(
    (id: AloSidebarCommand) => {
      commandsRef.current[id]?.();
      setOpenMobile(false);
    },
    [commandsRef, setOpenMobile],
  );

  useEffect(() => {
    const onAppTabCommand = (event: Event) => {
      const command = (event as CustomEvent<unknown>).detail;
      if (typeof command !== "string" || !Object.hasOwn(commandsRef.current, command)) return;
      runCommand(command as AloSidebarCommand);
    };
    window.addEventListener("alo-page-sidebar-command", onAppTabCommand);
    return () => window.removeEventListener("alo-page-sidebar-command", onAppTabCommand);
  }, [commandsRef, runCommand]);

  const partOpen = menu.items.some(
    ({ href }) => href === `${currentPathname}#${currentHash.replace(/^#/, "")}`,
  );
  const CloseIcon = isMobile ? X : PanelLeftClose;

  const renderEntries = (entries: MenuEntry[], quick = false) =>
    entries.map(({ id, label, Icon, command, href }) => {
      const isCurrentDestination =
        href !== undefined &&
        // The page itself steps back while one of its parts is open.
        !(href === currentPathname && partOpen) &&
        isAloSidebarLinkCurrent(
          href,
          currentPathname,
          currentHash,
          quick,
          quick && menu.items.some((item) => item.href === href),
        );
      const isActive = activeItem === id || isCurrentDestination;
      const className = `alo-page-sidebar-link${quick ? " alo-page-sidebar-quick-action" : ""}`;
      return (
        <SidebarMenuItem key={id}>
          <SidebarMenuButton
            asChild
            size="lg"
            isActive={isActive}
            tooltip={label}
            className={className}
          >
            {command ? (
              <button
                type="button"
                data-alo-sidebar-action={id}
                aria-current={isActive ? "page" : undefined}
                onClick={() => runCommand(command)}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </button>
            ) : (
              <a
                href={href}
                aria-current={isActive ? (href?.startsWith("#") ? "location" : "page") : undefined}
                onClick={(event) => {
                  openApp(event);
                  setOpenMobile(false);
                }}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </a>
            )}
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    });

  return (
    <>
      <AloPageSidebarTrigger className="studio-desktop-sidebar-toggle" />
      <Sidebar
        collapsible="offcanvas"
        className="alo-page-sidebar"
        mobileContentClassName="alo-page-sidebar-drawer"
      >
        <nav
          ref={navRef}
          inert={!isMobile && !open}
          id="alo-page-sidebar-navigation"
          aria-label={`${menu.name}-Menü`}
          className="alo-page-sidebar-nav"
          data-app={active}
        >
          <SidebarHeader className="alo-page-sidebar-header">
            <Link
              to="/"
              className="alo-page-sidebar-brand"
              aria-label={`${menu.name}: Zur Alo-Startseite`}
              onClick={() => setOpenMobile(false)}
            >
              <span className="alo-page-sidebar-mark" aria-hidden="true">
                <menu.Icon />
              </span>
              <span className="alo-page-sidebar-brand-copy">
                <strong>{menu.name}</strong>
                <small>{menu.subtitle}</small>
              </span>
            </Link>
            <button
              ref={closeRef}
              type="button"
              className="alo-page-sidebar-close"
              aria-label="Bereichsmenü schließen"
              onClick={() => (isMobile ? setOpenMobile(false) : setOpen(false))}
            >
              <CloseIcon aria-hidden="true" />
            </button>
          </SidebarHeader>
          <SidebarContent className="alo-page-sidebar-scroll">
            {menu.quickActions.length > 0 && (
              <SidebarGroup>
                <SidebarMenu aria-label="Schnellzugriff">
                  {renderEntries(menu.quickActions, true)}
                </SidebarMenu>
              </SidebarGroup>
            )}
            <SidebarGroup>
              <SidebarGroupLabel>{menu.groupLabel}</SidebarGroupLabel>
              <SidebarMenu>{renderEntries(menu.items)}</SidebarMenu>
            </SidebarGroup>
            {menu.history && (
              <SidebarGroup>
                <SidebarGroupLabel>Letzte Chats</SidebarGroupLabel>
                <SidebarMenu>
                  {recent.map((chat) => (
                    <SidebarMenuItem key={chat.id}>
                      <button
                        type="button"
                        className="alo-page-sidebar-recent"
                        aria-current={chat.current || undefined}
                        title={chat.title}
                        onClick={() => {
                          chat.open();
                          setOpenMobile(false);
                        }}
                      >
                        <span>{chat.title}</span>
                      </button>
                    </SidebarMenuItem>
                  ))}
                  {renderEntries([menu.history])}
                </SidebarMenu>
              </SidebarGroup>
            )}
            {menu.more && (
              <SidebarGroup>
                <SidebarGroupLabel>Mehr</SidebarGroupLabel>
                <SidebarMenu>{renderEntries(menu.more)}</SidebarMenu>
              </SidebarGroup>
            )}
          </SidebarContent>
          <SidebarFooter className="alo-page-sidebar-footer">
            <Link to="/areas" onClick={() => setOpenMobile(false)}>
              <House aria-hidden="true" />
              <span>Alle Apps</span>
            </Link>
            <Link to="/profile" onClick={() => setOpenMobile(false)}>
              <Settings2 aria-hidden="true" />
              <span>Einstellungen</span>
            </Link>
          </SidebarFooter>
        </nav>
      </Sidebar>
    </>
  );
}

export function AloPageSidebarTrigger({ className = "" }: { className?: string }) {
  const { isMobile, open, openMobile } = useSidebar();
  const expanded = isMobile ? openMobile : open;
  const label = expanded ? "Bereichsmenü ausblenden" : "Bereichsmenü einblenden";

  return (
    <SidebarTrigger
      className={`alo-page-sidebar-trigger ${className}`.trim()}
      aria-label={label}
      aria-controls="alo-page-sidebar-navigation"
      aria-expanded={expanded}
      title={label}
    />
  );
}
