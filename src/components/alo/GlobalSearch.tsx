import { searchArea, type SearchArea } from "@/lib/alo-ui";
import { useEffect, useRef, useState } from "react";
import { forgetRecentSearches, loadRecentSearches, rememberSearch } from "@/lib/search-recent";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { detectChatMode, loadRoomsForUser } from "@/lib/chat-backend";
import { getAloOwner, getAloOwnerEpoch, listAlo } from "@/lib/alo-store";
import { readChatStoreForSearch } from "@/lib/local-chat";
import type { AiSession } from "@/lib/super-ai-tools";
import { normalizeSearch, rankAloSearch, searchExcerptParts } from "@/lib/alo-search-ranking";
import { APP_SETTINGS_ENTRIES } from "@/lib/app-settings";
import { FOOTBALL_LEAGUES } from "@/lib/football";
import { EXERCISE_CONFIG } from "@/lib/exercises";
import { PROFILE_SETTINGS_CATEGORIES } from "@/lib/profile-settings";
import { listMiraMarketplaceDrafts } from "@/lib/mira-marketplace-drafts";
import { HOME_OTHER_AREAS, type AloWorkspaceToolId } from "@/lib/home-app-menus";
import { ALO_TOOL_CATALOG } from "@/lib/alo-tool-catalog";
import type { AloToolId } from "@/lib/alo-tools";
import type { Tool } from "@/lib/studio";
import type { PrivateGameId } from "@/lib/private-game-policy";
import {
  MARKETPLACE_CATALOG,
  type MarketplaceCategory,
  type MarketplaceRouteTarget,
} from "@/lib/marketplace";
import { ContentActions } from "./ContentActions";
import { AloEmptyState } from "./AloEmptyState";
import { SearchCommands } from "./SearchCommands";
import {
  taskPins,
  taskPinsKey,
  MAX_SEARCH_FAVORITES,
  pinnableCatalogue,
  readSearchFavorites,
  resolveSearchFavorites,
  searchFavoriteKey,
  searchFavoritesStorageKey,
  toggleSearchFavorite,
} from "@/lib/alo-search-favorites";
import { Bookmark } from "lucide-react";
type Hit = {
  id: string;
  title: string;
  text: string;
  source: string;
  searchText?: string;
  path: "/" | "/ai" | "/chat" | "/games" | "/programs" | "/profile" | MarketplaceRouteTarget;
  aloTab?: "today" | "collections";
  taskId?: string;
  sessionId?: string;
  roomId?: string;
  messageId?: string;
  gameId?: PrivateGameId;
  toolId?: AloWorkspaceToolId;
  smallToolId?: AloToolId;
  studioId?: Tool;
  exerciseId?: string;
  leagueId?: string;
  settingsCategory?: string;
  appSettingsId?: "mira" | "health";
};
const SETTINGS_ALIASES: Record<string, string> = {
  appearance: "Design Navigation Farbwelt Theme Stil Dunkelmodus Dark Mode Widget",
  privacy: "Daten Datenschutz Datenfreigabe Speicherort Synchronisierung Löschen",
  notifications: "Meldungen Erinnerungen Mitteilungen Push",
  security: "Passwort Konto Login Anmeldung",
  controls: "Haptik Vibration Sound",
};
const SETTINGS_CATEGORY_HITS: Hit[] = PROFILE_SETTINGS_CATEGORIES.map((category) => ({
  id: `settings-category-${category.id}`,
  title: category.title,
  text: category.subtitle,
  searchText: `Einstellungen Kategorien Übersicht ${SETTINGS_ALIASES[category.id] ?? ""} ${"keywords" in category ? category.keywords.join(" ") : ""}`,
  source: "Einstellungen",
  path: "/profile",
  settingsCategory: category.id,
}));
const APP_SETTINGS_HITS: Hit[] = APP_SETTINGS_ENTRIES.map((entry) => ({
  id: `app-settings-${entry.id}`,
  title: `${entry.title}-Einstellungen`,
  text: entry.description,
  searchText: entry.id === "mira" ? "KI API Schlüssel Modell" : "",
  source: "Einstellungen · App",
  path: entry.id === "mira" ? "/ai" : entry.id === "health" ? "/health" : "/alarm",
  ...(entry.id === "alarm" ? {} : { appSettingsId: entry.id }),
}));
const APP_CATEGORY_LABELS = {
  app: "Alo-App",
  area: "Bereich",
  tool: "Werkzeug",
} satisfies Record<MarketplaceCategory, string>;
const APP_HITS: Hit[] = MARKETPLACE_CATALOG.map<Hit>((plugin) => ({
  id: plugin.id,
  title: plugin.name,
  text: `${plugin.description} (${APP_CATEGORY_LABELS[plugin.category]} · ${plugin.publisher})`,
  source: "App · Marketplace",
  path:
    plugin.action.type === "navigate"
      ? plugin.action.to
      : plugin.action.type === "open-game"
        ? "/games"
        : "/",
  gameId: plugin.action.type === "open-game" ? plugin.action.gameId : undefined,
  toolId: plugin.action.type === "open-tool" ? plugin.action.toolId : undefined,
})).filter((hit) => hit.id !== "alo-football");
// The six workspace tools already have stable Marketplace search/favorite identities.
const TOOL_HITS: Hit[] = ALO_TOOL_CATALOG.filter(
  (tool) => tool.kind !== "workspace" || !APP_HITS.some((hit) => hit.toolId === tool.id),
).map<Hit>((tool) => ({
  id: `alo-tool-${tool.id}`,
  title: tool.title,
  text: tool.description,
  searchText: `${tool.id} ${tool.group} ${tool.aliases}`,
  source: "Alo · Werkzeug",
  path: "/tools",
  ...(tool.kind === "small"
    ? { smallToolId: tool.id }
    : tool.kind === "studio"
      ? { studioId: tool.id }
      : { toolId: tool.id }),
}));
const FOOTBALL_LEAGUE_HITS: Hit[] = FOOTBALL_LEAGUES.map((league) => ({
  id: league.id,
  leagueId: league.id,
  title: league.name,
  text:
    league.id === "deutschland"
      ? "Alo Fußball Nationalmannschaft Deutschland Länderspiele Termine Ergebnisse"
      : `Alo Fußball ${league.name} Tabelle Spieltage Ergebnisse Saison`,
  source: "Alo Fußball · Liga",
  path: "/football",
}));
/** Alo 1.251: Sports-Bereiche in der KI-Suche — abgeleitet aus dem echten Alo-Katalog (HOME_OTHER_AREAS). */
const SPORT_AREA_ROUTES = new Set([
  "/season",
  "/battle",
  "/battle-league",
  "/leaderboard",
  "/clubs",
]);
const SPORT_AREA_KEYWORDS: Record<string, string> = {
  "/season": "Verlauf Spiele Statistik",
  "/battle": "Duell direkter Vergleich",
  "/battle-league": "Liga Tabelle Duelle",
  "/leaderboard": "Punkte Bestenliste Vergleich",
  "/clubs": "Teams Vereine Community",
};
const SPORT_AREA_HITS: Hit[] = [
  {
    id: "sports-area-overview",
    title: "Sports-Übersicht",
    text: "Spiele Live Ergebnisse Fußball Ligen Sport Übersicht",
    source: "Alo Sports · Bereich",
    path: "/sports",
  },
  ...HOME_OTHER_AREAS.filter((area) => SPORT_AREA_ROUTES.has(area.to)).map((area) => ({
    id: `sports-area-${area.to.slice(1)}`,
    title: area.label,
    text: `${area.description} ${SPORT_AREA_KEYWORDS[area.to] ?? ""} Sport`,
    source: "Alo Sports · Bereich",
    path: area.to,
  })),
];

const EXERCISE_HITS: Hit[] = Object.entries(EXERCISE_CONFIG)
  .filter(([id]) => !id.startsWith("cali_"))
  .map(([id, config]) => ({
    id,
    title: config.repLabel,
    text: `${config.repLabel} Übung in Alo Health · Training und Bestwert ${config.idleHint}`,
    source: "Alo Health · Übung",
    path: "/exercises",
    exerciseId: id,
  }));
const PUBLIC_HITS: Hit[] = [
  ...SETTINGS_CATEGORY_HITS,
  ...APP_SETTINGS_HITS,
  ...APP_HITS,
  ...TOOL_HITS,
  ...FOOTBALL_LEAGUE_HITS,
  ...SPORT_AREA_HITS,
  ...EXERCISE_HITS,
];
function favoriteStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
type GlobalSearchProps = {
  userId: string;
  onNavigate: () => void;
  onPrivacy: () => void;
  onOpenAlo: (tab: AloWorkspaceToolId) => void;
  onOpenTool: (id: AloToolId, start?: string) => void;
};
export function GlobalSearch(props: GlobalSearchProps) {
  return <AccountGlobalSearch key={props.userId + ":" + getAloOwnerEpoch()} {...props} />;
}
function AccountGlobalSearch({ userId, onNavigate, onOpenAlo, onOpenTool }: GlobalSearchProps) {
  const [area, setArea] = useState<SearchArea>("all");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState(
    "Soforttreffer aus dem Alo-Katalog. Persönliche Mira-, Notiz-, Aufgaben- und Nexus-Inhalte werden erst nach ausdrücklichem Suchen geladen. Kein KI-Anbieter erhält die Suche.",
  );
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [favoriteEpoch] = useState(getAloOwnerEpoch);
  const [savedTasks, setSavedTasks] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<Hit[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoriteError, setFavoriteError] = useState("");
  const favoritesCurrent =
    Boolean(userId) && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch;
  useEffect(() => {
    if (!userId) return;
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch) return;
      setRevealed([]);
      try {
        setSavedTasks(taskPins(window.localStorage.getItem(taskPinsKey(userId))));
      } catch {
        setSavedTasks([]);
      }
      setFavorites(readSearchFavorites(favoriteStorage(), userId, PUBLIC_HITS));
    };
    refresh();
    const key = searchFavoritesStorageKey(userId);
    const onStorage = (event: StorageEvent) => {
      if (event.key === taskPinsKey(userId) || event.key === key || event.key === null) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, favoriteEpoch]);
  const toggleTask = (id: string) => {
    if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch) return;
    try {
      const key = taskPinsKey(userId);
      const currentIds = new Set(listAlo("task", userId).map((t) => t.id));
      const old = taskPins(window.localStorage.getItem(key)).filter((key) => currentIds.has(key));
      const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
      if (
        next.length > MAX_SEARCH_FAVORITES ||
        taskPins(JSON.stringify(next)).length !== next.length ||
        !currentIds.has(id)
      )
        throw Error();
      window.localStorage.setItem(key, JSON.stringify(next));
      setSavedTasks(next);
      setRevealed((items) => items.filter((t) => t.id !== id));
      setFavoriteError("");
    } catch {
      setFavoriteError("Aufgabe nicht angeheftet. Maximal zwölf aktuelle Aufgaben sind möglich.");
    }
  };
  const revealTasks = () => {
    if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch) return;
    if (revealed.length) {
      setRevealed([]);
      return;
    }
    try {
      const rows = listAlo("task", userId);
      const pins = savedTasks.flatMap((id): Hit[] => {
        const t = rows.find((row) => row.id === id);
        return t
          ? [
              {
                id,
                taskId: id,
                title: String(t.body.title ?? "Aufgabe"),
                text: "",
                source: "Alo · Aufgabe",
                path: "/ai",
                aloTab: "today",
              },
            ]
          : [];
      });
      setRevealed(pins);
      setFavoriteError(pins.length ? "" : "Keine angeheftete Aufgabe verfügbar.");
    } catch {
      setFavoriteError("Aufgaben nicht verfügbar.");
    }
  };
  const pin = (hit: Hit) => {
    if (!favoritesCurrent || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch)
      return;
    const result = toggleSearchFavorite(favoriteStorage(), userId, hit, PUBLIC_HITS);
    setFavorites(result.keys);
    setFavoriteError(result.error ?? "");
  };
  const request = useRef(0);
  useEffect(() => {
    if (userId) setRecent(loadRecentSearches(window.localStorage, userId));
    return () => {
      request.current += 1;
    };
  }, [userId]);
  const run = async (searchValue?: string) => {
    const q = (searchValue ?? query).trim();
    setRevealed([]);
    const token = ++request.current;
    setHits([]);
    setSubmitted(Boolean(normalizeSearch(q)));
    if (!normalizeSearch(q)) {
      setBusy(false);
      return;
    }
    if (getAloOwnerEpoch() !== favoriteEpoch) return;
    if (!userId || getAloOwner() !== userId) {
      setHits(rankAloSearch(PUBLIC_HITS, q));
      setBusy(false);
      setStatus("Öffentlicher Alo-Katalog · persönliche Suche erst nach Anmeldung.");
      return;
    }
    setBusy(true);
    const all: Hit[] = [...PUBLIC_HITS];
    const warnings: string[] = [];
    try {
      // Only this account's records. Never fall back to unscoped legacy Mira history.
      for (const row of listAlo("mira", userId)) {
        const session = row.body as unknown as AiSession;
        if (
          !Array.isArray(session.messages) ||
          typeof session.title !== "string" ||
          typeof session.id !== "string"
        )
          continue;
        for (const [i, m] of session.messages.entries()) {
          if (!m || typeof m.content !== "string") continue;
          all.push({
            id: `${session.id}:${i}`,
            title: session.title,
            text: `${m.content}${m.plan ? `\nPlan: ${m.plan.title} · ${m.plan.sets} × ${m.plan.reps}` : ""}`,
            source: m.plan ? "Mira · Trainingsvorschlag" : "Mira",
            path: "/ai",
            sessionId: session.id,
          });
        }
      }
      for (const row of listAlo(undefined, userId).filter((r) =>
        ["capture", "note", "task", "collection"].includes(r.kind),
      ))
        all.push({
          id: row.id,
          title: String(
            row.body.title ??
              (row.kind === "note"
                ? "Trainingsnotiz"
                : row.kind === "task"
                  ? "Aufgabe"
                  : row.kind === "collection"
                    ? "Sammlung"
                    : "Ablage"),
          ),
          text: String(row.body.text ?? row.body.title ?? ""),
          source:
            row.kind === "note"
              ? "Training · Notiz"
              : `Alo · ${String(row.body.source ?? ({ capture: "Ablage", task: "Aufgabe", collection: "Sammlung" } as Record<string, string>)[row.kind] ?? "Alo")}`,
          path: row.kind === "note" ? "/" : "/ai",
          aloTab: row.kind === "note" ? undefined : row.kind === "task" ? "today" : "collections",
          ...(row.kind === "task" ? { taskId: row.id } : {}),
        });
      for (const draft of listMiraMarketplaceDrafts(userId))
        all.push({
          id: draft.sessionId,
          title: draft.name,
          text: `Persönliche Marketplace-App (Entwurf von Mira) · ${draft.providerLabel}`,
          source: "Mira · App-Entwurf",
          path: "/ai",
          sessionId: draft.sessionId,
        });
      const store = readChatStoreForSearch(userId);
      for (const m of store?.messages ?? []) {
        if (!m || typeof m.content !== "string" || typeof m.id !== "string") continue;
        all.push({
          id: m.id,
          title:
            store?.rooms.find((r) => r.id === m.room_id)?.name ??
            store?.dms.find((d) => d.id === m.conversation_id)?.other_name ??
            "Nexus",
          text: m.content,
          source: "Nexus · nur auf diesem Gerät",
          path: "/chat",
          roomId: m.room_id ?? undefined,
          messageId: m.id,
        });
      }
    } catch {
      warnings.push("Lokale persönliche Quellen nicht vollständig geladen");
    }
    const localCount = all.length;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (token !== request.current) return;
      if (getAloOwnerEpoch() !== favoriteEpoch) return;
      if (session?.user.id && session.user.id !== userId) {
        setHits([]);
        setBusy(false);
        setStatus("Konto gewechselt. Suche zum Schutz deiner Daten zurückgesetzt.");
        return;
      }
      if (!session) throw new Error("Nicht angemeldet");
      const { data, error } = await supabase
        .from("programs")
        .select("id,title,description")
        .limit(200);
      if (token !== request.current) return;
      if (getAloOwnerEpoch() !== favoriteEpoch) return;
      if (error) warnings.push("Trainingsprogramme nicht erreichbar");
      for (const p of data ?? [])
        all.push({
          id: p.id,
          title: p.title,
          text: p.description,
          source: "Training · Programm",
          path: "/programs",
        });
      const plans = await supabase
        .from("training_plans")
        .select("id,summary,week_start")
        .eq("user_id", userId)
        .order("week_start", { ascending: false })
        .limit(100);
      if (token !== request.current) return;
      if (getAloOwnerEpoch() !== favoriteEpoch) return;
      if (plans.error) warnings.push("Gespeicherte Wochenpläne nicht erreichbar");
      for (const p of plans.data ?? [])
        all.push({
          id: p.id,
          title: `Wochenplan ${p.week_start}`,
          text: p.summary,
          source: "Training · Wochenplan",
          path: "/ai",
        });
      const mode = await detectChatMode();
      if (token !== request.current) return;
      if (getAloOwnerEpoch() !== favoriteEpoch) return;
      if (mode !== "local") {
        const rooms = await loadRoomsForUser(userId);
        if (token !== request.current) return;
        if (getAloOwnerEpoch() !== favoriteEpoch) return;
        // Query via ordinary authenticated REST and existing RLS, never a definer search bypass.
        const term = q.split(/\s+/)[0].replace(/[\\%_]/g, "\\$&");
        const msgs = await supabase
          .from("messages" as never)
          .select("id,content,room_id,conversation_id")
          .ilike("content", `%${term}%`)
          .order("created_at", { ascending: false })
          .limit(100);
        if (token !== request.current) return;
        if (getAloOwnerEpoch() !== favoriteEpoch) return;
        if (msgs.error) warnings.push("Nexus Cloud-Suche fehlgeschlagen");
        for (const m of (msgs.data ?? []) as unknown as Array<{
          id: string;
          content: string;
          room_id: string | null;
        }>) {
          if (!m || typeof m.content !== "string" || typeof m.id !== "string") continue;
          all.push({
            id: m.id,
            title: rooms.find((r) => r.id === m.room_id)?.name ?? "Zugängliche Unterhaltung",
            text: m.content,
            source: "Nexus · Cloud",
            path: "/chat",
            roomId: m.room_id ?? undefined,
            messageId: m.id,
          });
        }
      }
      const { data: finalAuth } = await supabase.auth.getSession();
      if (token !== request.current) return;
      if (getAloOwnerEpoch() !== favoriteEpoch) return;
      if (finalAuth.session?.user.id !== userId) {
        all.splice(localCount);
        warnings.push("Kontositzung nicht mehr bestätigt; Cloud-Ergebnisse entfernt");
      }
    } catch {
      all.splice(localCount);
      warnings.push("Netzwerkdaten nicht vollständig geladen");
    }
    if (token !== request.current) return;
    if (getAloOwnerEpoch() !== favoriteEpoch) return;
    if (getAloOwner() !== userId) {
      setHits([]);
      setBusy(false);
      setStatus("Konto gewechselt. Suche zum Schutz deiner Daten zurückgesetzt.");
      return;
    }
    const results = rankAloSearch(all, q);
    if (results.length > 0) {
      try {
        setRecent(rememberSearch(window.localStorage, userId, q));
      } catch {
        /* search still works */
      }
    }
    setHits(results.slice(0, 100));
    setBusy(false);
    setStatus(
      `${results.length} Treffer. ${warnings.length ? warnings.join("; ") + ". Lokale Suche bleibt verfügbar." : "Quellen geladen."}`,
    );
  };
  const pinnedHits = favoritesCurrent
    ? [...revealed, ...resolveSearchFavorites(favorites, PUBLIC_HITS)]
    : [];
  const showingPins = !query.trim() && pinnedHits.length > 0;
  const visibleHits = (
    showingPins
      ? pinnedHits
      : submitted && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch
        ? hits
        : rankAloSearch(PUBLIC_HITS, query)
  )
    .filter((h) => area === "all" || searchArea(h.source) === area)
    .slice(0, showingPins ? pinnedHits.length : submitted ? 100 : 6);
  return (
    <div className="space-y-3">
      <h2 className="sr-only">Überall suchen</h2>
      <form
        className="alo-search-form flex gap-2"
        data-alo-field
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <input
          type="search"
          aria-label="Überall suchen"
          autoFocus
          value={query}
          onChange={(e) => {
            request.current += 1;
            setQuery(e.target.value);
            setHits([]);
            setBusy(false);
            setSubmitted(false);
            setStatus("Soforttreffer aus dem Alo-Katalog. Persönliche Inhalte erst nach Suchen.");
          }}
          placeholder="2+2, Training, Mira, Nexus, Apps, Spiele …"
        />
        <button type="submit" className="alo-btn-primary" disabled={busy || !query.trim()}>
          {busy ? "Sucht …" : "Suchen"}
        </button>
      </form>
      {!query.trim() && recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Zuletzt gesucht</span>
          {recent.map((entry) => (
            <button
              key={entry}
              type="button"
              aria-label={`Nach ${entry} suchen`}
              onClick={() => {
                setQuery(entry);
                void run(entry);
              }}
              className="alo-btn"
            >
              {entry}
            </button>
          ))}
          <button
            type="button"
            aria-label="Zuletzt gesuchte Begriffe vergessen"
            onClick={() => {
              forgetRecentSearches(window.localStorage, userId);
              setRecent([]);
            }}
            className="text-xs text-muted-foreground underline hover:text-foreground"
          >
            Vergessen
          </button>
        </div>
      )}
      <SearchCommands
        userId={userId}
        query={query}
        onNavigate={onNavigate}
        onOpenAlo={onOpenAlo}
        onOpenTool={onOpenTool}
        onDone={() => {
          request.current += 1;
          setQuery("");
          setHits([]);
          setBusy(false);
          setSubmitted(false);
          setStatus("Soforttreffer aus dem Alo-Katalog. Persönliche Inhalte erst nach Suchen.");
        }}
      />
      <label className="ws-scope">
        Bereich
        <select
          aria-label="Suche nach Bereich filtern"
          value={area}
          onChange={(e) => setArea(e.target.value as SearchArea)}
        >
          <option value="all">Alle Bereiche</option>
          <option value="training">Training</option>
          <option value="mira">Mira</option>
          <option value="nexus">Nexus</option>
          <option value="alo">Alo & Einstellungen</option>
        </select>
      </label>
      {query.trim() && submitted && !busy && visibleHits.length === 0 && (
        <AloEmptyState
          illustration="search"
          title="Noch kein passender Treffer."
          hint="Nutze einen kürzeren Suchbegriff oder wähle „Alle Bereiche“."
        />
      )}
      <p role="status" className="text-xs text-muted-foreground">
        {status}
      </p>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Suchumfang und Datenschutz</summary>
        <p className="mt-2">
          Apps, Spiele und Werkzeuge werden lokal im Alo-Katalog durchsucht. Cloud-Suche: bis zu 100
          Nexus-Treffer, 100 Wochenpläne und 200 Programme; kein vollständiges Archiv oder
          Anhang-OCR.
        </p>
      </details>
      {favoritesCurrent && (
        <p className="text-xs text-muted-foreground">
          {showingPins
            ? "Angeheftete Treffer"
            : "Katalogtreffer und Aufgaben lassen sich anheften. Gespeichert wird nur die Kennung."}
        </p>
      )}
      {favoritesCurrent && !query.trim() && savedTasks.length > 0 && (
        <button type="button" className="alo-btn" onClick={revealTasks}>
          {revealed.length ? "Aufgaben ausblenden" : "Angeheftete Aufgaben anzeigen"}
        </button>
      )}
      {favoriteError && (
        <p role="status" className="text-xs text-destructive">
          {favoriteError}
        </p>
      )}
      {showingPins && visibleHits.length === 0 && (
        <p className="text-xs text-muted-foreground">Keine Suchfavoriten in diesem Bereich.</p>
      )}
      {!submitted && query.trim() && visibleHits.length > 0 && (
        <p className="ws-count">Soforttreffer aus dem Alo-Katalog</p>
      )}
      {submitted && !busy && visibleHits.length > 0 && (
        <p className="ws-count">{visibleHits.length} Treffer im gewählten Bereich</p>
      )}
      {visibleHits.map((h) => (
        <article className="alo-card" key={`${h.source}:${h.id}`}>
          <p className="text-xs font-semibold text-primary">{h.source}</p>
          <h3 className="font-semibold">{h.title}</h3>
          <p className="line-clamp-4 whitespace-pre-wrap text-sm">
            {searchExcerptParts(h.text, query).map((part, index) =>
              part.match ? (
                <mark
                  key={index}
                  className="rounded-sm bg-foreground/15 px-0.5 font-semibold text-foreground"
                >
                  {part.text}
                </mark>
              ) : (
                part.text
              ),
            )}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {favoritesCurrent && pinnableCatalogue(PUBLIC_HITS).includes(h) && (
              <button
                type="button"
                className="alo-btn min-h-11"
                aria-pressed={favorites.includes(searchFavoriteKey(h))}
                aria-label={`${h.title} ${favorites.includes(searchFavoriteKey(h)) ? "von Suchfavoriten lösen" : "als Suchfavorit anheften"}`}
                onClick={() => pin(h)}
              >
                <Bookmark
                  aria-hidden="true"
                  size={14}
                  className={favorites.includes(searchFavoriteKey(h)) ? "fill-current" : ""}
                />
                {favorites.includes(searchFavoriteKey(h)) ? "Angeheftet" : "Anheften"}
              </button>
            )}
            {favoritesCurrent && h.taskId && (
              <button
                type="button"
                className="alo-btn"
                aria-pressed={savedTasks.includes(h.taskId)}
                onClick={() => toggleTask(h.taskId!)}
              >
                {savedTasks.includes(h.taskId) ? "Von Favoriten lösen" : "Aufgabe anheften"}
              </button>
            )}
            {h.taskId ? (
              <button
                className="alo-btn"
                onClick={() => {
                  if (getAloOwner() !== userId) return;
                  const event = new CustomEvent("alo-open-task", {
                    cancelable: true,
                    detail: { userId, id: h.taskId },
                  });
                  if (window.dispatchEvent(event)) onOpenAlo("today");
                }}
              >
                Aufgabe öffnen
              </button>
            ) : h.aloTab ? (
              <button className="alo-btn" onClick={() => onOpenAlo(h.aloTab!)}>
                Quelle öffnen
              </button>
            ) : h.smallToolId ? (
              <button
                type="button"
                className="alo-btn"
                onClick={() => {
                  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch)
                    return;
                  onOpenTool(h.smallToolId!);
                }}
              >
                Werkzeug öffnen
              </button>
            ) : h.studioId ? (
              <Link
                to="/tools"
                search={{ studio: h.studioId }}
                className="text-sm font-semibold text-primary"
                onClick={(event) => {
                  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch) {
                    event.preventDefault();
                    return;
                  }
                  onNavigate();
                }}
              >
                Werkzeug öffnen
              </Link>
            ) : h.toolId ? (
              <button
                className="alo-btn"
                onClick={() => {
                  if (userId && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch)
                    onOpenAlo(h.toolId!);
                }}
              >
                Werkzeug öffnen
              </button>
            ) : h.appSettingsId ? (
              <Link
                to="/settings/apps/$appId"
                params={{ appId: h.appSettingsId }}
                search={{ from: "" }}
                className="text-sm font-semibold text-primary"
                onClick={onNavigate}
              >
                App-Einstellungen öffnen
              </Link>
            ) : h.settingsCategory ? (
              <Link
                to="/settings/$category"
                params={{ category: h.settingsCategory }}
                className="text-sm font-semibold text-primary"
                onClick={onNavigate}
              >
                Einstellung öffnen
              </Link>
            ) : h.exerciseId ? (
              <Link
                to="/workout/$exerciseId"
                params={{ exerciseId: h.exerciseId }}
                className="text-sm font-semibold text-primary"
                onClick={onNavigate}
              >
                Übung öffnen
              </Link>
            ) : h.gameId ? (
              <Link
                to="/games"
                search={{ game: h.gameId }}
                className="text-sm font-semibold text-primary"
                onClick={onNavigate}
              >
                Spiel öffnen
              </Link>
            ) : h.leagueId ? (
              <Link
                to="/football"
                search={{ liga: h.leagueId }}
                className="text-sm font-semibold text-primary"
                onClick={onNavigate}
              >
                Liga öffnen
              </Link>
            ) : (
              <Link
                to={h.path}
                className="text-sm font-semibold text-primary"
                onClick={() => {
                  if (h.sessionId) window.sessionStorage.setItem("alo-open-mira", h.sessionId);
                  if (h.roomId)
                    window.sessionStorage.setItem(
                      "alo-open-nexus",
                      JSON.stringify({
                        kind: "room",
                        id: h.roomId,
                        userId,
                        messageId: h.messageId,
                      }),
                    );
                  onNavigate();
                }}
              >
                {h.path === "/chat" && !h.roomId ? "Nexus öffnen" : "Quelle öffnen"}
              </Link>
            )}
            {submitted && getAloOwner() === userId && (
              <ContentActions
                userId={userId}
                title={h.title}
                text={h.text}
                source={h.source}
                onMiraNavigate={onNavigate}
              />
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
