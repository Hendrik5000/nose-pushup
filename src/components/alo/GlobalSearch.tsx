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
  type MarketplaceIconId,
  type MarketplaceCategory,
  type MarketplaceRouteTarget,
} from "@/lib/marketplace";
import { ContentActions } from "./ContentActions";
import { AloEmptyState } from "./AloEmptyState";
import { SearchCommands } from "./SearchCommands";
import { spotlightAnswer } from "@/lib/spotlight-answer";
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
import {
  ArrowRight,
  Bookmark,
  ChevronRight,
  History,
  ListTodo,
  LockKeyhole,
  MoreHorizontal,
  Search,
  X,
} from "lucide-react";
import { readRecentToolHistory } from "@/lib/recent-tool-history";
import { HitPicture } from "./HitPicture";
import "./global-search.css";
export type Hit = {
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
  icon?: MarketplaceIconId;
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
  icon: plugin.icon,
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
const AREAS: [SearchArea, string][] = [
  ["all", "Alle"],
  ["training", "Training"],
  ["mira", "Mira"],
  ["nexus", "Nexus"],
  ["alo", "Alo"],
];
/** What the search can do beyond finding. A tap only writes it into the field. */
const EXAMPLES = ["300 ml Wasser", "90 min in h", "Wecker 6:45", "Aufgabe: Mathe lernen"];
const SCOPE = [
  "Soforttreffer aus dem Alo-Katalog. Persönliche Mira-, Notiz-, Aufgaben- und Nexus-Inhalte werden erst nach ausdrücklichem Suchen geladen. Kein KI-Anbieter erhält die Suche.",
  "Gesucht wird in Training, Mira, Nexus, Apps, Spiele und mehr. Apps, Spiele und Werkzeuge werden lokal im Alo-Katalog durchsucht.",
  "Cloud-Suche: bis zu 100 Nexus-Treffer, 100 Wochenpläne und 200 Programme; kein vollständiges Archiv und kein Text aus Anhängen.",
];
const QUICK_APPS = [
  "alo-mira",
  "alo-nexus-chat",
  "alo-health-overview",
  "alo-alarm",
  "alo-leaderboard",
  "alo-postfach",
];
/** The tools used last, filled up with the main apps. */
function quickHits(userId: string, epoch: number): Hit[] {
  const tools = readRecentToolHistory(userId, epoch).flatMap((id) =>
    PUBLIC_HITS.filter((hit) => (hit.smallToolId ?? hit.studioId ?? hit.toolId) === id).slice(0, 1),
  );
  const apps = QUICK_APPS.flatMap((id) => APP_HITS.filter((hit) => hit.id === id));
  return [...tools.filter((hit) => hit.toolId !== "search").slice(0, 3), ...apps].slice(0, 6);
}
function favoriteStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
/** The whole row opens the hit; its words stay for everyone who does not see the arrow. */
function Opens({ children }: { children: string }) {
  return (
    <>
      <span className="sr-only">{children}</span>
      <ChevronRight aria-hidden="true" />
    </>
  );
}
type GlobalSearchProps = {
  userId: string;
  initialQuery?: string;
  onNavigate: () => void;
  onPrivacy: () => void;
  onOpenAlo: (tab: AloWorkspaceToolId) => void;
  onOpenTool: (id: AloToolId, start?: string) => void;
};
export function GlobalSearch(props: GlobalSearchProps) {
  return <AccountGlobalSearch key={props.userId + ":" + getAloOwnerEpoch()} {...props} />;
}
function AccountGlobalSearch({
  userId,
  initialQuery = "",
  onNavigate,
  onOpenAlo,
  onOpenTool,
}: GlobalSearchProps) {
  const [area, setArea] = useState<SearchArea>("all");
  const [query, setQuery] = useState(initialQuery);
  const [hits, setHits] = useState<Hit[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [favoriteEpoch] = useState(getAloOwnerEpoch);
  const [savedTasks, setSavedTasks] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<Hit[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoriteError, setFavoriteError] = useState("");
  const current = () =>
    Boolean(userId) && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch;
  const favoritesCurrent = current();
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
    if (userId && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch)
      setRecent(loadRecentSearches(window.localStorage, userId));
    return () => {
      request.current += 1;
    };
  }, [userId, favoriteEpoch]);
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
  const typed = Boolean(query.trim());
  const localAnswer = spotlightAnswer(query) !== null;
  const quick = typed || !favoritesCurrent ? [] : quickHits(userId, favoriteEpoch);
  const change = (value: string) => {
    request.current += 1;
    setQuery(value);
    setHits([]);
    setBusy(false);
    setSubmitted(false);
    setStatus("");
  };
  const field = useRef<HTMLInputElement>(null);
  // Found rows keep their side actions behind one button, so the words have room.
  const [more, setMore] = useState("");
  const row = (h: Hit, tile = false) => {
    const key = `${h.source}:${h.id}`;
    const found = typed && submitted && favoritesCurrent;
    const pins = (
      <>
        {" "}
        {!tile && favoritesCurrent && pinnableCatalogue(PUBLIC_HITS).includes(h) && (
          <button
            type="button"
            className="search-side"
            aria-pressed={favorites.includes(searchFavoriteKey(h))}
            aria-label={`${h.title} ${favorites.includes(searchFavoriteKey(h)) ? "von Suchfavoriten lösen" : "als Suchfavorit anheften"}`}
            onClick={() => pin(h)}
          >
            <Bookmark
              aria-hidden="true"
              className={favorites.includes(searchFavoriteKey(h)) ? "fill-current" : ""}
            />
            <span>{favorites.includes(searchFavoriteKey(h)) ? "Lösen" : "Anheften"}</span>
          </button>
        )}
        {favoritesCurrent && h.taskId && (
          <button
            type="button"
            className="search-side"
            aria-label={`${h.title} ${savedTasks.includes(h.taskId) ? "von Favoriten lösen" : "anheften"}`}
            aria-pressed={savedTasks.includes(h.taskId)}
            onClick={() => toggleTask(h.taskId!)}
          >
            <Bookmark
              aria-hidden="true"
              className={savedTasks.includes(h.taskId) ? "fill-current" : ""}
            />
            <span>{savedTasks.includes(h.taskId) ? "Lösen" : "Anheften"}</span>
          </button>
        )}
      </>
    );
    return (
      <article
        key={key}
        data-tile={tile || undefined}
        data-long={tile && /[^\s-]{12}/.test(h.title) ? true : undefined}
      >
        <HitPicture hit={h} />
        <div className="search-words">
          <h4>{h.title}</h4>
          {!tile && <small>{h.source}</small>}
          {!tile && h.text && (
            <p>
              {searchExcerptParts(h.text, query).map((part, index) =>
                part.match ? <mark key={index}>{part.text}</mark> : part.text,
              )}
            </p>
          )}
        </div>
        <div className="search-acts">
          {found ? (
            <button
              type="button"
              className="search-side"
              aria-expanded={more === key}
              aria-label={`Mehr zu ${h.title}`}
              onClick={() => setMore(more === key ? "" : key)}
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          ) : (
            pins
          )}
          {h.taskId ? (
            <button
              className="search-open"
              onClick={() => {
                if (!current()) return;
                const event = new CustomEvent("alo-open-task", {
                  cancelable: true,
                  detail: { userId, id: h.taskId },
                });
                if (window.dispatchEvent(event)) onOpenAlo("today");
              }}
            >
              <Opens>Aufgabe öffnen</Opens>
            </button>
          ) : h.aloTab ? (
            <button
              className="search-open"
              onClick={() => {
                if (current()) onOpenAlo(h.aloTab!);
              }}
            >
              <Opens>Quelle öffnen</Opens>
            </button>
          ) : h.smallToolId ? (
            <button
              type="button"
              className="search-open"
              onClick={() => {
                if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch)
                  return;
                onOpenTool(h.smallToolId!);
              }}
            >
              <Opens>Werkzeug öffnen</Opens>
            </button>
          ) : h.studioId ? (
            <Link
              to="/tools"
              search={{ studio: h.studioId }}
              className="search-open"
              onClick={(event) => {
                if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== favoriteEpoch) {
                  event.preventDefault();
                  return;
                }
                onNavigate();
              }}
            >
              <Opens>Werkzeug öffnen</Opens>
            </Link>
          ) : h.toolId ? (
            <button
              className="search-open"
              onClick={() => {
                if (userId && getAloOwner() === userId && getAloOwnerEpoch() === favoriteEpoch)
                  onOpenAlo(h.toolId!);
              }}
            >
              <Opens>Werkzeug öffnen</Opens>
            </button>
          ) : h.appSettingsId ? (
            <Link
              to="/settings/apps/$appId"
              params={{ appId: h.appSettingsId }}
              search={{ from: "" }}
              className="search-open"
              onClick={onNavigate}
            >
              <Opens>App-Einstellungen öffnen</Opens>
            </Link>
          ) : h.settingsCategory ? (
            <Link
              to="/settings/$category"
              params={{ category: h.settingsCategory }}
              className="search-open"
              onClick={onNavigate}
            >
              <Opens>Einstellung öffnen</Opens>
            </Link>
          ) : h.exerciseId ? (
            <Link
              to="/workout/$exerciseId"
              params={{ exerciseId: h.exerciseId }}
              className="search-open"
              onClick={onNavigate}
            >
              <Opens>Übung öffnen</Opens>
            </Link>
          ) : h.gameId ? (
            <Link
              to="/games"
              search={{ game: h.gameId }}
              className="search-open"
              onClick={onNavigate}
            >
              <Opens>Spiel öffnen</Opens>
            </Link>
          ) : h.leagueId ? (
            <Link
              to="/football"
              search={{ liga: h.leagueId }}
              className="search-open"
              onClick={onNavigate}
            >
              <Opens>Liga öffnen</Opens>
            </Link>
          ) : (
            <Link
              to={h.path}
              className="search-open"
              onClick={(event) => {
                if ((h.sessionId || h.roomId) && !current()) {
                  event.preventDefault();
                  return;
                }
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
              <Opens>
                {tile
                  ? "App öffnen"
                  : h.path === "/chat" && !h.roomId
                    ? "Nexus öffnen"
                    : "Quelle öffnen"}
              </Opens>
            </Link>
          )}
        </div>
        {found && more === key && (
          <div className="search-more">
            {pins}
            <ContentActions
              userId={userId}
              title={h.title}
              text={h.text}
              source={h.source}
              onMiraNavigate={onNavigate}
            />
          </div>
        )}
      </article>
    );
  };
  const commands = (
    <SearchCommands
      userId={userId}
      query={query}
      onNavigate={onNavigate}
      onOpenAlo={onOpenAlo}
      onOpenTool={onOpenTool}
      onDone={() => change("")}
    />
  );
  return (
    <div className="global-search">
      <h2 className="sr-only">Überall suchen</h2>
      <form
        className="alo-search-form"
        data-alo-field
        data-busy={busy || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          if (!localAnswer) void run();
        }}
      >
        <Search aria-hidden="true" />
        <input
          ref={field}
          type="search"
          aria-label="Überall suchen"
          autoFocus
          value={query}
          onChange={(e) => change(e.target.value)}
          placeholder="Was suchst du?"
          enterKeyHint="search"
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="Eingabe leeren"
            onClick={() => {
              change("");
              field.current?.focus();
            }}
          >
            <X aria-hidden="true" />
          </button>
        )}
        <button
          type="submit"
          className="search-go"
          aria-label={busy ? "Sucht …" : "Suchen"}
          disabled={busy || !typed}
        >
          <ArrowRight aria-hidden="true" />
        </button>
      </form>
      {(typed || showingPins) && (
        <div className="search-areas" role="group" aria-label="Suche nach Bereich filtern">
          {AREAS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={area === id} onClick={() => setArea(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* A local answer is never submitted, so it keeps its place and its state. */}
      {!submitted && commands}
      {typed && !localAnswer && !submitted && favoritesCurrent && (
        <button type="button" className="search-deep" onClick={() => void run()}>
          <span aria-hidden="true">
            <Search />
          </span>
          <span>
            Auch in deinen Inhalten suchen
            <small>Mira, Nexus, Notizen, Aufgaben und Pläne</small>
          </span>
          <ChevronRight aria-hidden="true" />
        </button>
      )}
      {query.trim() && submitted && !busy && visibleHits.length === 0 && (
        <AloEmptyState
          illustration="search"
          title="Noch kein passender Treffer."
          hint="Nutze einen kürzeren Suchbegriff oder wähle „Alle“."
        />
      )}
      {busy && (
        <div className="search-waiting" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      <p
        role="status"
        className={
          !busy && (!status || status.endsWith("Quellen geladen.")) ? "sr-only" : "search-note"
        }
      >
        {busy ? "Deine Inhalte werden durchsucht …" : status}
      </p>
      {favoriteError && (
        <p role="status" className="search-note" data-problem>
          {favoriteError}
        </p>
      )}
      {(showingPins || (typed && visibleHits.length > 0)) && (
        <section className="search-block">
          <header>
            <h3>
              {showingPins ? "Angeheftet" : submitted ? `${visibleHits.length} Treffer` : "In Alo"}
            </h3>
          </header>
          {visibleHits.length > 0 ? (
            <div className="search-rows">{visibleHits.map((h) => row(h))}</div>
          ) : (
            <p className="search-note">Nichts Angeheftetes in diesem Bereich.</p>
          )}
        </section>
      )}
      {submitted && !busy && commands}
      {favoritesCurrent && !typed && savedTasks.length > 0 && (
        <button type="button" className="search-deep" onClick={revealTasks}>
          <span aria-hidden="true">
            <ListTodo />
          </span>
          <span>{revealed.length ? "Aufgaben ausblenden" : "Angeheftete Aufgaben anzeigen"}</span>
          <ChevronRight aria-hidden="true" />
        </button>
      )}
      {!typed && favoritesCurrent && recent.length > 0 && (
        <section className="search-block">
          <header>
            <h3>Zuletzt gesucht</h3>
            <button
              type="button"
              aria-label="Vergessen: zuletzt gesuchte Begriffe"
              onClick={() => {
                if (!current()) return;
                forgetRecentSearches(window.localStorage, userId);
                setRecent([]);
              }}
            >
              Vergessen
            </button>
          </header>
          <div className="search-chips">
            {recent.map((entry) => (
              <button
                key={entry}
                type="button"
                aria-label={`Nach ${entry} suchen`}
                onClick={() => {
                  if (!current()) return;
                  change(entry);
                  if (!spotlightAnswer(entry)) void run(entry);
                }}
              >
                <History aria-hidden="true" />
                {entry}
              </button>
            ))}
          </div>
        </section>
      )}
      {quick.length > 0 && (
        <section className="search-block">
          <header>
            <h3>Schnell öffnen</h3>
          </header>
          <div className="search-tiles">{quick.map((h) => row(h, true))}</div>
        </section>
      )}
      {!typed && favoritesCurrent && (
        <section className="search-block">
          <header>
            <h3>Gleich hier erledigen</h3>
          </header>
          <div className="search-chips">
            {EXAMPLES.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => {
                  change(entry);
                  field.current?.focus();
                }}
              >
                {entry}
              </button>
            ))}
          </div>
        </section>
      )}
      {!typed && (
        <details className="search-about">
          <summary>
            <LockKeyhole aria-hidden="true" />
            Was wird durchsucht?
          </summary>
          {SCOPE.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <p>Von Angeheftetem wird nur die Kennung gespeichert, nicht der Inhalt.</p>
        </details>
      )}
    </div>
  );
}
