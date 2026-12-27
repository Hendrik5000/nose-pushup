import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import "@/alo-compact-list.css";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { ALO_WORKSPACE_MENU_ORDER, ALO_WORKSPACE_TOOLS } from "@/lib/home-app-menus";
import { matchesWorkspaceTool } from "@/lib/workspace-tool-search";

export const Route = createFileRoute("/_authenticated/tools")({
  head: () => ({
    meta: [
      { title: "Alo-Werkzeuge — Alo" },
      { name: "description", content: "Schnellzugriffe auf die vorhandenen Alo-Werkzeuge." },
    ],
  }),
  component: AloToolsPage,
});

const orderedTools = ALO_WORKSPACE_MENU_ORDER.map(
  (id) => ALO_WORKSPACE_TOOLS.find((tool) => tool.id === id)!,
);

function AloToolsPage() {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setQuery("");
    search.current?.focus();
  };
  const openTool = (toolId: (typeof orderedTools)[number]["id"]) => {
    window.dispatchEvent(new CustomEvent("alo-open", { detail: toolId }));
  };

  const filtered = orderedTools.filter((tool) => matchesWorkspaceTool(tool, query));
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
        <div className="alo-compact-list-search">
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
            {filtered.length} Treffer
          </output>
        )}
      </form>
      {filtered.length === 0 && (
        <div className="alo-compact-list-empty">
          <p>Keine passenden Werkzeuge.</p>
          <button type="button" onClick={clearSearch}>
            Alle anzeigen
          </button>
        </div>
      )}
      <nav className="alo-compact-list-content" aria-label="Alo-Werkzeuge">
        <ul>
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
                >
                  <AloArtwork id={id} fallback={<Icon aria-hidden="true" />} />
                  <span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                  <ChevronRight className="alo-compact-list-arrow" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </main>
  );
}
