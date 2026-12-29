import { lazyPart } from "@/components/alo/lazy-part";
import { studios, type Tool } from "@/lib/studio";
import {
  AudioLines,
  Files,
  Crop,
  Inbox,
  QrCode,
  BookOpen,
  MessageSquare,
  Utensils,
  Pencil,
  Backpack,
  Trophy,
  Clipboard,
} from "lucide-react";
import { TravelDiary } from "@/components/alo/TravelDiary";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, Target, X } from "lucide-react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import "@/alo-compact-list.css";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { DartsMiniGame } from "@/components/DartsMiniGame";
import { ALO_WORKSPACE_MENU_ORDER, ALO_WORKSPACE_TOOLS } from "@/lib/home-app-menus";
import { getAdminAreaAccess } from "@/lib/admin.functions";
import { ALO_TOOLS, isAloTool, openAloTool, type AloToolId } from "@/lib/alo-tools";
import { TOOL_ICONS } from "@/components/tools/tool-icons";
import { matchesWorkspaceTool } from "@/lib/workspace-tool-search";

const Studio = lazyPart(() => import("@/components/studio/Studio").then((m) => m.Studio));
const icons = {
  check: AudioLines,
  pdf: Files,
  image: Crop,
  inbox: Inbox,
  qr: QrCode,
  study: BookOpen,
  prompts: MessageSquare,
  recipes: Utensils,
  board: Pencil,
  travel: Backpack,
  score: Trophy,
  clip: Clipboard,
};
const DARTS_TOOL = {
  id: "darts",
  label: "Dart-Duell",
  description: "Admin-Dartduell gegen KI oder echten Spieler im 1v1",
};

export const Route = createFileRoute("/_authenticated/tools")({
  validateSearch: (search: Record<string, unknown>): { game?: "darts"; tool?: AloToolId } => ({
    ...(search.game === "darts" ? { game: "darts" } : {}),
    ...(isAloTool(search.tool) ? { tool: search.tool } : {}),
  }),
  beforeLoad: async ({ search, context }) => {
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

/** What someone comes back to every day stands first. */
const SMALL_TOOLS: readonly AloToolId[] = [
  "shopping",
  "countdown",
  "diary",
  "grades",
  "cards",
  "freetime",
  "max",
  "plates",
  "warmup",
  "metronome",
  "body",
  "sleepfit",
];

function AloToolsPage() {
  const { user, canPlayDarts, dartsAdminAccountId } = Route.useRouteContext();
  const { game, tool: asked } = Route.useSearch();
  useEffect(() => {
    if (asked) openAloTool(asked);
  }, [asked]);
  const [studio, setStudio] = useState<Tool | null>(null);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setQuery("");
    search.current?.focus();
  };
  const openTool = (toolId: (typeof orderedTools)[number]["id"]) => {
    window.dispatchEvent(new CustomEvent("alo-open", { detail: toolId }));
  };

  const dartsAllowed = canPlayDarts && dartsAdminAccountId === user.id;
  if (game === "darts" && dartsAllowed) return <DartsMiniGame key={user.id} userId={user.id} />;

  if (studio) return <Studio owner={user.id} tool={studio} close={() => setStudio(null)} />;
  const local = (Object.keys(studios) as Tool[]).filter((id) =>
    matchesWorkspaceTool({ id, label: studios[id][0], description: studios[id][1] }, query),
  );
  const filtered = orderedTools.filter((tool) => matchesWorkspaceTool(tool, query));
  const showDarts = dartsAllowed && matchesWorkspaceTool(DARTS_TOOL, query);
  const diary =
    !user.is_anonymous &&
    "reisetagebuch ort erinnerungen foto reisejahr".includes(query.trim().toLowerCase());
  const small = SMALL_TOOLS.filter((id) =>
    matchesWorkspaceTool(
      {
        id,
        label: ALO_TOOLS[id].name,
        description: `${ALO_TOOLS[id].hint} ${ALO_TOOLS[id].words}`,
      },
      query,
    ),
  );
  const resultCount =
    local.length + small.length + filtered.length + (showDarts ? 1 : 0) + (diary ? 1 : 0);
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
        {query.trim() && (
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
      <nav className="alo-compact-list-content" aria-label="Alo-Werkzeuge">
        <ul>
          {showDarts && (
            <li>
              <Link
                to="/tools"
                search={{ game: "darts" }}
                className="alo-compact-list-row"
                aria-label="Dart-Duell öffnen"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                  <Target aria-hidden="true" />
                </span>
                <span>
                  <strong>{DARTS_TOOL.label}</strong>
                  <small>{DARTS_TOOL.description}</small>
                </span>
                <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
              </Link>
            </li>
          )}
          {orderedTools.map((tool) => {
            if (!filtered.includes(tool)) return null;
            const { id, label, icon: Icon, description } = tool;
            return (
              <li key={id}>
                <button
                  data-tool={id}
                  type="button"
                  onClick={() => openTool(id)}
                  className="alo-compact-list-row"
                  aria-label={`${label} öffnen`}
                  aria-describedby={`alo-tool-${id}`}
                >
                  <AloArtwork id={id} fallback={<Icon aria-hidden="true" />} />
                  <span>
                    <strong>{label}</strong>
                    <small id={`alo-tool-${id}`}>{description}</small>
                  </span>
                  <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
                </button>
              </li>
            );
          })}
          {small.map((id) => {
            const Icon = TOOL_ICONS[id];
            const { name, hint, area } = ALO_TOOLS[id];
            return (
              <li key={id}>
                <button
                  data-tool={id}
                  type="button"
                  onClick={() => openAloTool(id)}
                  className="alo-compact-list-row"
                  aria-haspopup="dialog"
                  aria-label={`${name} öffnen`}
                  aria-describedby={`alo-tool-${id}`}
                >
                  <span className="alo-compact-tool" data-area={area} aria-hidden="true">
                    <Icon />
                  </span>
                  <span>
                    <strong>{name}</strong>
                    <small id={`alo-tool-${id}`}>{hint}</small>
                  </span>
                  <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
                </button>
              </li>
            );
          })}
          {local.map((id) => {
            const Icon = icons[id];
            return (
              <li key={id}>
                <button
                  type="button"
                  className="alo-compact-list-row"
                  onClick={() => setStudio(id)}
                >
                  <span className="alo-compact-list-icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{studios[id][0]}</strong>
                    <small>{studios[id][1]}</small>
                  </span>
                  <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
                </button>
              </li>
            );
          })}
          {diary && (
            <li>
              <TravelDiary key={user.id} owner={user.id} />
            </li>
          )}
        </ul>
      </nav>
    </main>
  );
}
