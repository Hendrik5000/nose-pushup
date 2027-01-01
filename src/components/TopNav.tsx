import { MiraMark } from "@/components/mira/MiraMark";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ComponentType, type SVGProps } from "react";
import {
  Activity,
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  CodeXml,
  ListChecks,
  Dumbbell,
  Footprints,
  Grid2X2,
  HeartPulse,
  History,
  MessageCircle,
  MonitorSmartphone,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import {
  getNavigationVisible,
  getStoredNavigationLayout,
  updateNavigationForScroll,
  type NavigationLayoutId,
} from "@/lib/navigation-layout";

import { MIRA_QUICK_COMMAND, MiraQuickDialog } from "@/components/alo/MiraQuickDialog";
import { getAloOwner } from "@/lib/alo-store";
import { BrowserTabsIcon } from "@/components/browser/BrowserTabsIcon";
import { useBrowserBar } from "@/lib/browser-bar";
import { getMountedPostfachSections, samePostfachSections } from "@/lib/postfach-navigation";
import { useDisplayedPathname } from "@/hooks/useDisplayedPage";
import { scrollMotion } from "@/lib/alo-motion";

type ContextTab = {
  id: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  to?: string;
  hash?: string;
  command?: string;
};
type AppTabConfig = { id: string; label: string; tabs: ContextTab[] };
const tab = (
  id: string,
  label: string,
  Icon: ContextTab["Icon"],
  destination: Pick<ContextTab, "to" | "hash" | "command">,
): ContextTab => ({ id, label, Icon, ...destination });

function getAppTabs(pathname: string): AppTabConfig | null {
  if (pathname === "/health")
    return {
      id: "health",
      label: "Alo Health",
      tabs: [
        tab("today", "Heute", HeartPulse, { hash: "health-today" }),
        tab("activity", "Aktivität", Activity, { hash: "health-activity" }),
        tab("sleep", "Schlaf", Star, { hash: "health-sleep" }),
        tab("fitness", "Fitness", BarChart3, { hash: "health-fitness" }),
        tab("sources", "Quellen", MonitorSmartphone, { hash: "health-sources" }),
        tab("entry", "Erfassen", Plus, { hash: "health-entry" }),
      ],
    };

  if (
    ["/training", "/programs", "/exercises", "/coach", "/calisthenics"].includes(pathname) ||
    pathname.startsWith("/workout/") ||
    pathname.startsWith("/cali-workout/")
  )
    return {
      id: "training",
      label: "Training",
      tabs: [
        tab("overview", "Übersicht", Activity, { to: "/training" }),
        tab("programs", "Programme", CalendarDays, { to: "/programs" }),
        tab("exercises", "Übungen", Dumbbell, { to: "/exercises" }),
        tab("calisthenics", "Calisthenics", Footprints, { to: "/calisthenics" }),
        tab("coach", "Coach", Sparkles, { to: "/coach" }),
      ],
    };

  if (
    ["/sports", "/football", "/clubs", "/leaderboard", "/season"].includes(pathname) ||
    pathname.startsWith("/match/")
  )
    return {
      id: "sports",
      label: "Alo Sports",
      tabs: [
        tab("live", "Spiele", Activity, { to: "/sports" }),
        tab("football", "Ligen", Trophy, { to: "/football" }),
        tab("clubs", "Teams", Users, { to: "/clubs" }),
        tab("ranking", "Rangliste", BarChart3, { to: "/leaderboard" }),
        tab("season", "Saison", CalendarDays, { to: "/season" }),
      ],
    };

  if (pathname === "/battle" || pathname === "/battle/")
    return {
      id: "battle",
      label: "Battle",
      tabs: [
        tab("duel", "Duell", Trophy, { to: "/battle" }),
        tab("league", "Liga", BarChart3, { to: "/battle-league" }),
      ],
    };

  if (pathname === "/battle-league")
    return {
      id: "battle-league",
      label: "Battle-Liga",
      tabs: [
        tab("duel", "Duell", Swords, { to: "/battle" }),
        tab("ranking", "Dein Ranking", Trophy, { hash: "battle-ranking" }),
        tab("leaderboard", "Rangliste", BarChart3, { hash: "battle-leaderboard" }),
      ],
    };

  if (pathname === "/ai")
    return {
      id: "mira",
      label: "Mira",
      tabs: [
        tab("chat", "Chat", MessageCircle, { command: "mira-view-chat" }),
        tab("new", "Neuer Chat", Sparkles, { command: "mira-new-chat" }),
        tab("history", "Verlauf", History, { command: "mira-view-history" }),
        tab("tasks", "Aufgaben", ClipboardList, { command: "mira-view-tasks" }),
        tab("devices", "Geräte", MonitorSmartphone, { to: "/mira-devices" }),
        tab("agent", "Agent", ListChecks, { to: "/mira-agent" }),
        tab("code", "Alo Code", CodeXml, { to: "/alo-code" }),
        tab("settings", "KI-Setup", Settings2, { command: "mira-open-settings" }),
      ],
    };

  if (pathname === "/mira-devices" || pathname === "/mira-agent" || pathname === "/alo-code")
    return {
      id: "mira",
      label: "Mira",
      tabs: [
        tab("chat", "Chat", MessageCircle, { to: "/ai" }),
        tab("devices", "Geräte", MonitorSmartphone, { to: "/mira-devices" }),
        tab("agent", "Agent", ListChecks, { to: "/mira-agent" }),
        tab("code", "Alo Code", CodeXml, { to: "/alo-code" }),
      ],
    };

  if (pathname === "/chat")
    return {
      id: "nexus",
      label: "Nexus",
      tabs: [
        tab("chats", "Chats", MessageCircle, { command: "nexus-open-list" }),
        tab("search", "Suchen", Search, { command: "nexus-open-search" }),
        tab("room", "Neuer Raum", Users, { command: "nexus-new-room" }),
        tab("dm", "Neue DM", MessageCircle, { command: "nexus-new-dm" }),
        tab("export", "Exportieren", ClipboardList, { command: "nexus-export-current" }),
      ],
    };

  if (pathname === "/alarm")
    return {
      id: "alarm",
      label: "Wecker",
      tabs: [
        tab("settings", "Weckzeit", AlarmClock, { hash: "alarm-settings" }),
        tab("saved", "Gespeichert", ClipboardList, { hash: "alarm-saved" }),
        tab("notice", "Hinweis", BookOpen, { hash: "alarm-note" }),
      ],
    };

  if (pathname === "/postfach")
    return {
      id: "postfach",
      label: "Postfach",
      tabs: [
        tab("open", "Offen", MessageCircle, { hash: "postfach-open" }),
        tab("reminders", "Aufgaben", ClipboardList, { hash: "postfach-reminders" }),
        tab("history", "Verlauf", History, { hash: "postfach-history" }),
        tab("add", "Freunde", Users, { hash: "postfach-add" }),
      ],
    };

  if (pathname === "/admin")
    return {
      id: "admin",
      label: "Admin",
      tabs: [
        tab("digest", "Feature-Digest", ClipboardList, { hash: "feature-release-digest-title" }),
        tab("overview", "Übersicht", ShieldCheck, { hash: "admin-sections-title" }),
      ],
    };

  if (pathname === "/browser")
    return {
      id: "browser",
      label: "Alo Browser",
      tabs: [
        tab("back", "Zurück", ArrowLeft, { command: "browser-back" }),
        tab("forward", "Vor", ArrowRight, { command: "browser-forward" }),
        tab("tabs", "Tabs", BrowserTabsIcon, { command: "browser-tabs" }),
        tab("mira", "Mira", MiraMark, { command: "browser-mira" }),
      ],
    };

  if (pathname === "/tools" || pathname === "/marketplace")
    return {
      id: "tools",
      label: pathname === "/marketplace" ? "Marketplace" : "Werkzeuge",
      tabs: [
        tab("tools", "Werkzeuge", Wrench, { to: "/tools" }),
        tab("areas", "Apps", Activity, { to: "/areas" }),
        tab("marketplace", "Marketplace", Star, { to: "/marketplace" }),
      ],
    };

  const settingsIds = [
    ["profile", "Profil", Users],
    ["apps", "Apps", MonitorSmartphone],
    ["appearance", "Darstellung", Star],
    ["training", "Training", Dumbbell],
    ["community", "Community", MessageCircle],
    ["notifications", "Meldungen", AlarmClock],
    ["controls", "Bedienung", Settings2],
    ["privacy", "Datenschutz", ShieldCheck],
    ["history", "Verlauf", History],
    ["support", "Hilfe", BookOpen],
  ] as const;
  if (pathname === "/profile" || pathname.startsWith("/settings/"))
    return {
      id: "settings",
      label: "Einstellungen",
      tabs: settingsIds.map(([id, label, Icon]) =>
        tab(id, label, Icon, { to: id === "profile" ? "/profile" : `/settings/${id}` }),
      ),
    };

  return null;
}

const GLOBAL_ITEMS = [
  { to: "/areas", label: "Apps", icon: Grid2X2 },
  { to: "/ai", label: "Mira", icon: MiraMark },
  { to: "/chat", label: "Nexus Chat", icon: MessageCircle },
  { to: "/exercises", label: "Übungen", icon: Dumbbell },
  { to: "/profile", label: "Einstellungen", icon: Settings2 },
] as const;

/** App-specific glass tab bar. Home and fullscreen gameplay intentionally keep their own canvas/navigation. */
/** Apps without the dock, where Mira is not one tap away otherwise. A running workout stays free. */
const MIRA_TAB_APPS = new Set(["sports", "tools", "admin"]);
const MIRA_TAB = tab("mira", "Mira", MiraMark, { command: MIRA_QUICK_COMMAND });

/** `docked`: only the area's own tabs, placed above the Alo dock. */
export function AppNavigation({ docked = false }: { docked?: boolean } = {}) {
  const pathname = useDisplayedPathname();
  /** Where a tap is leading: marks the tab at once, while the page is still loading. */
  const target = useRouterState({ select: (s) => s.location.pathname });
  const appContext = getAppTabs(pathname);
  const browserBar = useBrowserBar();
  const [postfachSections, setPostfachSections] = useState<readonly string[]>([]);
  useEffect(() => {
    if (pathname !== "/postfach") {
      setPostfachSections((previous) => (previous.length ? [] : previous));
      return;
    }
    const sync = () => {
      const current = getMountedPostfachSections(document);
      setPostfachSections((previous) =>
        samePostfachSections(previous, current) ? previous : current,
      );
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"],
    });
    return () => observer.disconnect();
  }, [pathname]);
  // Known only in the browser; visitors without an account have no Mira.
  const [owner, setOwner] = useState<string | null>(null);
  useEffect(() => setOwner(getAloOwner()), [pathname]);
  const miraOwner = !docked && appContext && MIRA_TAB_APPS.has(appContext.id) ? owner : null;
  const context =
    appContext && miraOwner
      ? { ...appContext, tabs: [...appContext.tabs, MIRA_TAB] }
      : appContext?.id === "postfach"
        ? {
            ...appContext,
            tabs: appContext.tabs.filter(
              (item) => item.hash && postfachSections.includes(item.hash),
            ),
          }
        : appContext;
  const [hash, setHash] = useState("");
  const [enabled, setEnabled] = useState(getNavigationVisible);
  const [layout, setLayout] = useState<NavigationLayoutId>(getStoredNavigationLayout);
  const [scrollVisible, setScrollVisible] = useState(true);

  useEffect(() => {
    const sync = () => {
      setEnabled(getNavigationVisible());
      setLayout(getStoredNavigationLayout());
      setScrollVisible(true);
    };
    sync();
    window.addEventListener("np-appearance-change", sync);
    return () => window.removeEventListener("np-appearance-change", sync);
  }, []);

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash.replace(/^#/, ""));
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [pathname]);

  useEffect(() => {
    setScrollVisible(true);
  }, [pathname]);

  useEffect(() => {
    const bottomLayout = layout === "bottom" || layout === "floating";
    if (!enabled || context || !bottomLayout) return;
    let state = { visible: true, anchorY: window.scrollY };
    const onScroll = () => {
      const y = window.scrollY;
      const focused =
        document.activeElement instanceof Element &&
        Boolean(document.activeElement.closest(".app-homebar"));
      state = updateNavigationForScroll(state, y, focused);
      setScrollVisible(state.visible);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [enabled, layout, pathname, context]);

  const hideModuleChrome = pathname.startsWith("/settings") || pathname.startsWith("/profile");
  const hideRouteChrome =
    pathname === "/" ||
    pathname.startsWith("/games") ||
    (pathname.startsWith("/battle/") && pathname !== "/battle/");
  const contextVisible =
    enabled && Boolean(context?.tabs.length) && !hideModuleChrome && !hideRouteChrome;
  const bottomLayout = layout === "bottom" || layout === "floating";
  const barVisible = enabled && bottomLayout && scrollVisible && !hideModuleChrome;
  const globalVisible = !docked && barVisible && !context && !hideRouteChrome;
  const navigationVisible = contextVisible || globalVisible;

  useEffect(() => {
    document.documentElement.dataset.navigationExpanded = String(navigationVisible);
    document.documentElement.dataset.contextNavigation = String(contextVisible);
    document.documentElement.dataset.contextApp = contextVisible ? (context?.id ?? "") : "";
    return () => {
      document.documentElement.dataset.contextNavigation = "false";
      document.documentElement.dataset.contextApp = "";
    };
  }, [navigationVisible, contextVisible, context?.id]);

  const tabsRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Only the row itself scrolls, so the page never jumps.
    const row = tabsRef.current;
    const current = row?.querySelector<HTMLElement>("[aria-current]");
    if (!docked || !row || !current) return;
    const offset = current.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += offset - (row.clientWidth - current.offsetWidth) / 2;
  }, [docked, pathname, hash, contextVisible]);

  if (contextVisible && context) {
    const unknownHealthHash =
      context.id === "health" && !context.tabs.some((tab) => tab.hash === hash);
    return (
      <>
        <nav
          className="app-homebar alo-context-tabbar"
          data-docked={docked || undefined}
          aria-label={`${context.label} – Bereiche`}
        >
          <ul ref={tabsRef} className="ah-segment homebar-items alo-context-tab-items">
            {context.tabs.map((item) => {
              const targetHash = item.hash;
              const defaultToday = item.id === "today" && (!hash || unknownHealthHash);
              const active = item.to
                ? target === item.to ||
                  target.startsWith(`${item.to}/`) ||
                  (item.to === "/football" && target.startsWith("/match/"))
                : targetHash
                  ? hash === targetHash || defaultToday
                  : false;
              const className = `homebar-link ${active ? "is-active" : ""}`;
              const content = (
                <>
                  <item.Icon className="homebar-icon" aria-hidden="true" />
                  <span>{item.label}</span>
                </>
              );
              return (
                <li key={item.id} className="alo-context-tab-item">
                  {targetHash ? (
                    <a
                      href={`#${targetHash}`}
                      aria-current={active ? "page" : undefined}
                      className={className}
                      onClick={(event) => {
                        if (context.id === "health") {
                          // The requested section may be in a hidden panel. Notify Health
                          // before scrolling, including when a closed form is opened again.
                          event.preventDefault();
                          window.history.replaceState(window.history.state, "", `#${targetHash}`);
                          window.dispatchEvent(new HashChangeEvent("hashchange"));
                          window.requestAnimationFrame(() => {
                            const section = document.getElementById(targetHash);
                            if (targetHash === "health-entry")
                              section?.querySelector("summary")?.focus({ preventScroll: true });
                            else if (section?.tabIndex === -1)
                              section.focus({ preventScroll: true });
                            section?.scrollIntoView({ behavior: scrollMotion(), block: "start" });
                          });
                          return;
                        }
                        const target = Array.from(
                          document.querySelectorAll<HTMLElement>("[id], [data-nav-target]"),
                        ).find((element) => {
                          const style = window.getComputedStyle(element);
                          return (
                            (element.id === targetHash ||
                              element.dataset.navTarget === targetHash) &&
                            element.getClientRects().length > 0 &&
                            style.visibility !== "hidden"
                          );
                        });
                        if (!target) return;
                        event.preventDefault();
                        window.history.replaceState(
                          window.history.state,
                          "",
                          `${window.location.pathname}${window.location.search}#${targetHash}`,
                        );
                        setHash(targetHash);
                        target.scrollIntoView({
                          behavior: scrollMotion(),
                          block: "start",
                        });
                        if (target.tabIndex === -1) target.focus({ preventScroll: true });
                      }}
                    >
                      {content}
                    </a>
                  ) : item.command ? (
                    <button
                      type="button"
                      className={className}
                      disabled={
                        (item.command === "browser-back" && !browserBar.canGoBack) ||
                        (item.command === "browser-forward" && !browserBar.canGoForward)
                      }
                      aria-controls={
                        item.command === "nexus-open-list" ? "nexus-mobile-chat-list" : undefined
                      }
                      onClick={() => {
                        if (item.command?.startsWith("browser-")) {
                          window.dispatchEvent(
                            new CustomEvent("alo-browser-tab", { detail: item.command }),
                          );
                        } else {
                          window.dispatchEvent(
                            new CustomEvent("alo-page-sidebar-command", { detail: item.command }),
                          );
                        }
                      }}
                    >
                      {content}
                    </button>
                  ) : (
                    <Link
                      to={item.to as never}
                      aria-current={active ? "page" : undefined}
                      className={className}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        {miraOwner && <MiraQuickDialog key={miraOwner} userId={miraOwner} pathname={pathname} />}
      </>
    );
  }

  if (docked) return null;

  return (
    <nav
      className="app-homebar"
      aria-label="Hauptnavigation"
      hidden={!globalVisible}
      inert={!globalVisible}
    >
      <ul className="ah-segment homebar-items">
        {GLOBAL_ITEMS.map((item) => {
          const active = target === item.to || target.startsWith(`${item.to}/`);
          return (
            <li key={item.to} className="min-w-0 flex-1">
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={`homebar-link ${active ? "is-active" : ""}`}
              >
                <item.icon className="homebar-icon" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
