import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, Target, X, type LucideIcon } from "lucide-react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import "@/alo-compact-list.css";
import "@/alo-tool-shelves.css";
import { AppIcon } from "@/components/alo/AppIcon";
import { lazyPart } from "@/components/alo/lazy-part";
import { TravelDiary } from "@/components/alo/TravelDiary";
import { DartsMiniGame } from "@/components/DartsMiniGame";
import { STUDIO_ICONS } from "@/components/studio/studio-icons";
import { TOOL_ICONS } from "@/components/tools/tool-icons";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import {
  readRecentToolHistory,
  RECENT_TOOL_CHANGE,
  recentToolHistoryKey,
  rememberRecentTool,
} from "@/lib/recent-tool-history";
import { getAdminAreaAccess } from "@/lib/admin.functions";
import { ALO_TOOLS, isAloTool, openAloTool, type AloToolId } from "@/lib/alo-tools";
import { ALO_WORKSPACE_MENU_ORDER, ALO_WORKSPACE_TOOLS } from "@/lib/home-app-menus";
import { isStudio, studios, type Tool } from "@/lib/studio";
import { TOOL_GROUPS, toolTurn, type AnyToolId } from "@/lib/tool-groups";
import { matchesWorkspaceTool } from "@/lib/workspace-tool-search";

const Studio = lazyPart(() => import("@/components/studio/Studio").then((m) => m.Studio));
const DARTS_TOOL = {
  id: "darts",
  label: "Dart-Duell",
  description: "Admin-Dartduell gegen KI oder echten Spieler im 1v1",
};

export const Route = createFileRoute("/_authenticated/tools")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { game?: "darts"; tool?: AloToolId; studio?: Tool } => ({
    // Named even when they are nothing, or the router would hand on what stands in the address.
    game: search.game === "darts" ? "darts" : undefined,
    tool: isAloTool(search.tool) ? search.tool : undefined,
    studio: isStudio(search.studio) ? search.studio : undefined,
  }),
  beforeLoad: async ({ search, context }) => {
    // A studio works without a network and shows nothing for administrators.
    if (search.studio && search.game !== "darts")
      return { canPlayDarts: false, dartsAdminAccountId: null };
    const canPlayDarts = await getAdminAreaAccess().catch(() => false);
    if (search.game === "darts" && !canPlayDarts) {
      throw redirect({ to: "/tools", search: {} });
    }
    return { canPlayDarts, dartsAdminAccountId: canPlayDarts ? context.user.id : null };
  },
  head: () => ({
    meta: [
      { title: "Alo-Werkzeuge — Alo" },
      { name: "description", content: "Schnellzugriffe auf die vorhandenen Alo-Werkzeuge." },
    ],
  }),
  component: AloToolsPage,
});

const orderedTools = ALO_WORKSPACE_MENU_ORDER.map((id) =>
  ALO_WORKSPACE_TOOLS.find((tool) => tool.id === id)!,
);

type Entry = {
  id: AnyToolId;
  label: string;
  description: string;
  Icon: LucideIcon;
  /** Opens above this page. */
  dialog: boolean;
};

function AloToolsPage() {
  const { user, canPlayDarts, dartsAdminAccountId } = Route.useRouteContext();
  const { game, tool: asked, studio: inAddress } = Route.useSearch();
  const navigate = Route.useNavigate();
  useEffect(() => {
    if (asked) openAloTool(asked);
  }, [asked]);
  // Shown at once; the address follows, so the back button of the phone leads back here.
  const [studio, setStudio] = useState<Tool | null>(inAddress ?? null);
  const openedHere = useRef(false);
  useEffect(() => setStudio(inAddress ?? null), [inAddress]);
  const [recentOwnerEpoch] = useState(getAloOwnerEpoch);
  const recentKey = recentToolHistoryKey(user.id);
  const [recent, setRecent] = useState(() => readRecentToolHistory(user.id, recentOwnerEpoch));
  useEffect(() => {
    const refresh = () => setRecent(readRecentToolHistory(user.id, recentOwnerEpoch));
    const onStorage = (event: StorageEvent) => {
      if (event.key === recentKey || event.key === null) refresh();
    };
    refresh();
    window.addEventListener(RECENT_TOOL_CHANGE, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(RECENT_TOOL_CHANGE, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [user.id, recentOwnerEpoch, recentKey]);
  useEffect(() => {
    if (studio) rememberRecentTool(user.id, recentOwnerEpoch, studio);
  }, [studio, user.id, recentOwnerEpoch]);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setQuery("");
    search.current?.focus();
  };
  const openTool = (toolId: (typeof orderedTools)[number]["id"]) => {
    window.dispatchEvent(new CustomEvent("alo-open", { detail: toolId }));
  };
  const open = (id: AnyToolId) => {
    if (isAloTool(id)) return openAloTool(id);
    if (!isStudio(id)) return openTool(id);
    openedHere.current = true;
    setStudio(id);
    void navigate({ search: { studio: id } });
  };
  const closeStudio = () => {
    setStudio(null);
    if (openedHere.current) window.history.back();
    else void navigate({ search: {}, replace: true });
    openedHere.current = false;
  };

  const dartsAllowed = canPlayDarts && dartsAdminAccountId === user.id;
  if (game === "darts" && dartsAllowed) return <DartsMiniGame key={user.id} userId={user.id} />;

  if (studio) return <Studio owner={user.id} tool={studio} close={closeStudio} />;
  const searching = !!query.trim();
  const filtered = orderedTools.filter((tool) => matchesWorkspaceTool(tool, query));
  const small = (Object.keys(ALO_TOOLS) as AloToolId[]).filter((id) =>
    matchesWorkspaceTool(
      {
        id,
        label: ALO_TOOLS[id].name,
        description: `${ALO_TOOLS[id].hint} ${ALO_TOOLS[id].words}`,
      },
      query,
    ),
  );
  const local = (Object.keys(studios) as Tool[]).filter((id) =>
    matchesWorkspaceTool({ id, label: studios[id][0], description: studios[id][1] }, query),
  );
  const found = new Map<AnyToolId, Entry>();
  for (const { id, label, description, icon: Icon } of filtered)
    found.set(id, { id, label, description, Icon, dialog: true });
  for (const id of small) {
    const { name, hint } = ALO_TOOLS[id];
    found.set(id, { id, label: name, description: hint, Icon: TOOL_ICONS[id], dialog: true });
  }
  for (const id of local) {
    const [label, description] = studios[id];
    found.set(id, { id, label, description, Icon: STUDIO_ICONS[id], dialog: false });
  }
  const showDarts = dartsAllowed && matchesWorkspaceTool(DARTS_TOOL, query);
  const diary =
    !user.is_anonymous &&
    "reisetagebuch ort erinnerungen foto reisejahr".includes(query.trim().toLowerCase());
  const resultCount = found.size + (showDarts ? 1 : 0) + (diary ? 1 : 0);
  const last = searching ? [] : recent.filter((id) => found.has(id));
  return (
    <main className="alo-compact-list" aria-labelledby="alo-tools-title">
      <header className="alo-compact-list-header">
        <Link to="/areas" aria-label="Zur App-Bibliothek">
          <ChevronLeft aria-hidden="true" />
        </Link>
        <h1 id="alo-tools-title">Werkzeuge</h1>
      </header>
      <form
        role="search"
        aria-label="Werkzeuge suchen"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="alo-compact-list-search" data-alo-field>
          <Search aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Werkzeuge filtern"
            placeholder="Werkzeug finden"
            value={query}
            maxLength={120}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query.length > 0 && (
            <button
              type="button"
              className="alo-tools-search-clear"
              aria-label="Suche löschen"
              onClick={clearSearch}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </div>
        {searching && (
          <output aria-live="polite" className="alo-tools-search-result">
            {resultCount} Treffer
          </output>
        )}
      </form>
      {resultCount === 0 && (
        <div className="alo-compact-list-empty">
          <p>Keine passenden Werkzeuge.</p>
          <button type="button" onClick={clearSearch}>
            Alle anzeigen
          </button>
        </div>
      )}
      <nav
        className="alo-compact-list-content alo-tool-shelves"
        aria-label="Alo-Werkzeuge"
        data-searching={searching || undefined}
      >
        {last.length > 0 && (
          <Shelf id="recent" label="Zuletzt benutzt" turn={0}>
            {last.map((id) => (
              <li key={id}>
                <ToolButton entry={found.get(id)!} open={open} again />
              </li>
            ))}
          </Shelf>
        )}
        {TOOL_GROUPS.map(({ id: group, label, turn, tools }) => {
          const inside = tools.filter((id) => found.has(id));
          if (!inside.length) return null;
          return (
            <Shelf key={group} id={group} label={label} turn={turn}>
              {inside.map((id) => (
                <li key={id}>
                  <ToolButton entry={found.get(id)!} open={open} />
                </li>
              ))}
            </Shelf>
          );
        })}
        {showDarts && (
          <Shelf id="admin" label="Nur für Admins" turn={0}>
            <li>
              <Link
                to="/tools"
                search={{ game: "darts" }}
                className="alo-compact-list-row"
                aria-label="Dart-Duell öffnen"
              >
                <AppIcon id="darts" Icon={Target} />
                <span>
                  <strong>{DARTS_TOOL.label}</strong>
                  <small>{DARTS_TOOL.description}</small>
                </span>
                <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
              </Link>
            </li>
          </Shelf>
        )}
        {diary && <TravelDiary key={user.id} owner={user.id} />}
      </nav>
    </main>
  );
}

function Shelf({
  id,
  label,
  turn,
  children,
}: {
  id: string;
  label: string;
  turn: number;
  children: ReactNode;
}) {
  return (
    <section
      data-shelf={id}
      aria-labelledby={`alo-shelf-${id}`}
      style={{ "--shelf-turn": turn } as CSSProperties}
    >
      <h2 id={`alo-shelf-${id}`}>{label}</h2>
      <ul>{children}</ul>
    </section>
  );
}

function ToolButton({
  entry: { id, label, description, Icon, dialog },
  open,
  again = false,
}: {
  entry: Entry;
  open: (id: AnyToolId) => void;
  /** The same tool stands in its group as well. */
  again?: boolean;
}) {
  const about = `alo-tool-${again ? "recent-" : ""}${id}`;
  return (
    <button
      data-tool={again ? undefined : id}
      type="button"
      onClick={() => open(id)}
      className="alo-compact-list-row"
      aria-haspopup={dialog ? "dialog" : undefined}
      aria-label={`${label} ${again ? "wieder " : ""}öffnen`}
      aria-describedby={about}
    >
      <AppIcon id={id} Icon={Icon} turn={toolTurn(id)} />
      <span>
        <strong>{label}</strong>
        <small id={about}>{description}</small>
      </span>
      <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
    </button>
  );
}
