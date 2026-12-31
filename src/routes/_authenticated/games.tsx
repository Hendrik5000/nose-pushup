import { useNeonhainAutosave } from "@/lib/use-neonhain-autosave";
import { gameShelf, shelves } from "@/lib/alo-day";
import { PrivateGameSettingsBridge } from "@/components/settings/PrivateGameSettingsBridge";
import { NeonhainSaveControls } from "@/components/NeonhainSaveControls";
import { neonhainPreviewAllowed, neonhainProductionAllowed } from "@/lib/neonhain-room-preview";
import type { NeonhainRoomRequest } from "@/lib/neonhain-room-api";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import { NeonhainPhotoExport } from "@/components/NeonhainPhotoExport";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import {
  ALO_GAMES,
  filterGamesByInput,
  GAME_INPUT_OPTIONS,
  gameInputLabel,
  type GameInputFilter,
} from "@/lib/games-catalog";
import { getPrivateGameDocument } from "@/lib/private-game.functions";
import { isCurrentPrivateGameDocument } from "@/lib/private-game-access-policy";
import { usePrivateGameAccess } from "@/lib/use-private-game-access";
import { parseGamesSearch, type PrivateGameId } from "@/lib/private-game-policy";
import { toggleGameFullscreen } from "@/lib/game-fullscreen";
import cityArtUrl from "@/assets/neonhain/city-art.bin?url";
import { isNeonhainArtRequest } from "@/lib/neonhain-art";
import { readNeonhainScreen, type NeonhainScreen } from "@/lib/neonhain-screen";
import { useQuickMenu } from "@/components/alo/AloQuickMenu";
import { AloMobileShell } from "@/components/alo/AloMobileShell";
import { createNeonhainAudio, readNeonhainAudio } from "@/lib/neonhain-audio";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  CarFront,
  ChevronLeft,
  Crown,
  Gamepad2,
  Grid2X2,
  Home,
  Info,
  LoaderCircle,
  LockKeyhole,
  Maximize2,
  Menu,
  Minimize2,
  Play,
  Rocket,
  Shield,
  Star,
  X,
  Zap,
} from "lucide-react";
import "@/alo-compact-list.css";
import "@/alo-game-page.css";
import { GameChallenges } from "@/components/GameChallenges";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { GameCover } from "@/components/games/GameCover";
import { AxoBakeryLinks } from "@/components/games/AxoBakeryLinks";
import "@/components/games/game-covers.css";
import {
  emptyGameExtras,
  lastAvailableGame,
  toggleGameFavorite,
  formatLastPlayed,
  formatSessionCount,
  startGameSession,
  type GameExtrasStore,
} from "@/lib/extras-stores";
import { useChessMatch } from "@/lib/chess-match";
import { useKupferkernProgress } from "@/lib/kupferkern-progress";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  getAccountPreferenceStatus,
  saveAccountPreference,
  subscribeAccountPreference,
  resolveGameFavoritesConflict,
  hasGameFavoritesBackup,
  restoreGameFavoritesBackup,
} from "@/lib/account-preferences-sync";
import {
  readGameFavoritePreference,
  validGameFavoritePreference,
} from "@/lib/game-account-favorites";
import { readEngagement, writeEngagement, hasLegacyEngagement } from "@/lib/private-engagement";

type GameLoadState =
  | {
      game: PrivateGameId;
      userId: string;
      revision: number;
      status: "loading" | "failed";
    }
  | {
      game: PrivateGameId;
      userId: string;
      revision: number;
      document: string;
      status: "loaded";
    };
// Spiele-Liste jetzt zentral in games-catalog.ts (eine Quelle der Wahrheit
// für Route und Home-Widget) — Verhalten unverändert.
const GAMES = ALO_GAMES;
const requestNeonhainRoom: NeonhainRoomRequest = async (data) => {
  const { neonhainRoom } = await import("@/lib/neonhain-room.functions");
  return neonhainRoom({ data });
};
const requestNeonhainPilotAvailability = async (owner: string) => {
  const { neonhainPilotAvailability } = await import("@/lib/neonhain-room.functions");
  return neonhainPilotAvailability({ data: { expected_owner: owner } });
};
const neonhainRoomPilotEnabled = neonhainProductionAllowed(
  ALO_PUBLIC_BACKEND,
  import.meta.env.VITE_NEONHAIN_MULTIPLAYER_ENABLED,
  import.meta.env.PROD,
);
const neonhainRoomPreviewEnabled = neonhainPreviewAllowed(
  ALO_PUBLIC_BACKEND,
  import.meta.env.VITE_NEONHAIN_MULTIPLAYER_STAGING_URL,
  import.meta.env.VITE_NEONHAIN_MULTIPLAYER_PREVIEW,
  !import.meta.env.DEV,
);
const NeonhainRoomPanel = lazy(() =>
  import("@/components/NeonhainRoomPanel").then((module) => ({
    default: module.NeonhainRoomPanel,
  })),
);
const ChessPhotoAnalysis = lazy(() =>
  import("@/components/chess/ChessPhotoAnalysis").then((module) => ({
    default: module.ChessPhotoAnalysis,
  })),
);
export const Route = createFileRoute("/_authenticated/games")({
  ssr: false,
  validateSearch: parseGamesSearch,
  head: () => ({
    meta: [
      { title: "Alo-Spiele" },
      { name: "description", content: "Alo-Spiele für Alo-Konten und Gastzugänge." },
    ],
  }),
  component: GamesHub,
});
function GamesHub() {
  const { game: selectedGame } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!selectedGame) return <GamesCatalog key={user.id + ":" + ownerEpoch} />;
  return <GamesPlayer key={user.id} selectedGame={selectedGame} />;
}

const catalogIcons = {
  "grid-defense": Shield,
  kupferkern: Zap,
  "neon-starfighter": Rocket,
  chess: Crown,
  "neonhain-city-drive": CarFront,
};

function GamesCatalog() {
  const { user } = Route.useRouteContext();
  const ownerEpoch = getAloOwnerEpoch();
  const accountId = user.is_anonymous || getAloOwner() !== user.id ? null : user.id;
  const available = GAMES.map((entry) => entry.game);
  const [gameExtras, setGameExtras] = useState(() => readEngagement("game-extras", accountId));
  const [favoriteMessage, setFavoriteMessage] = useState("");
  const [favoriteSync, setFavoriteSync] = useState(() =>
    accountId ? getAccountPreferenceStatus(accountId, "game-favorites") : "local",
  );
  useEffect(() => {
    if (!accountId) return;
    const refresh = () => {
      if (getAloOwner() !== accountId || getAloOwnerEpoch() !== ownerEpoch) return;
      setGameExtras(readEngagement("game-extras", accountId));
      setFavoriteSync(getAccountPreferenceStatus(accountId, "game-favorites"));
    };
    refresh();
    const unsubscribe = subscribeAccountPreference(accountId, "game-favorites", refresh, true);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [accountId, ownerEpoch]);
  const [inputFilter, setInputFilter] = useState<GameInputFilter>("all");
  const [detailsGame, setDetailsGame] = useState<PrivateGameId | null>(null);
  const latest = lastAvailableGame(gameExtras, available);
  const latestEntry = GAMES.find((entry) => entry.game === latest);
  const [shelf, setShelf] = useState<keyof typeof shelves>("all");
  const ordered = gameShelf(filterGamesByInput(GAMES, inputFilter), gameExtras, shelf);
  const history = (game: PrivateGameId) => {
    // The name already stands above: only "gestern gespielt" is news here.
    const played = formatLastPlayed(gameExtras, game)?.replace(/^.*?: /, "");
    return [
      played && played[0].toUpperCase() + played.slice(1),
      formatSessionCount(gameExtras, game),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const toggleFavorite = (game: PrivateGameId) => {
    if (!accountId) {
      setFavoriteMessage("Melde dich an, um Spielfavoriten zu speichern.");
      return;
    }
    if (getAloOwner() !== accountId || getAloOwnerEpoch() !== ownerEpoch) return;
    if (getAccountPreferenceStatus(accountId, "game-favorites") === "conflict") {
      setFavoriteMessage("Bitte zuerst zwischen Konto- und Gerätefavoriten wählen.");
      return;
    }
    try {
      const current = readGameFavoritePreference(accountId, window.localStorage) ?? [];
      const next = toggleGameFavorite(
        { ...emptyGameExtras(), favorites: current },
        game,
        available,
      );
      if (!next || !validGameFavoritePreference(next.favorites))
        throw Error("Ungültige Spielfavoriten.");
      const saved = saveAccountPreference(accountId, "game-favorites", next.favorites);
      setGameExtras(readEngagement("game-extras", accountId));
      setFavoriteSync(getAccountPreferenceStatus(accountId, "game-favorites"));
      setFavoriteMessage(saved ? "" : "Konto-Speicherung nicht bestätigt. Bitte prüfen.");
    } catch {
      setFavoriteMessage("Favoriten nicht gespeichert. Vorhandene Daten bleiben erhalten.");
    }
  };
  return (
    <main className="alo-games-catalog alo-compact-list" aria-labelledby="alo-games-catalog-title">
      <header className="alo-compact-list-header">
        <Link to="/ai" aria-label="Zurück zu Mira">
          <ChevronLeft aria-hidden="true" />
        </Link>
        <h1 id="alo-games-catalog-title">Spiele</h1>
      </header>
      <nav className="alo-compact-list-content" aria-label="Spiele und Hubs">
        {latestEntry && (
          <section aria-labelledby="alo-games-last-title">
            <h2 id="alo-games-last-title">Weiterspielen</h2>
            <Link
              className="alo-game-hero"
              to="/games"
              search={{ game: latestEntry.game }}
              aria-label={`${latestEntry.title} weiterspielen`}
            >
              <GameCover id={latestEntry.game} fallback={<Gamepad2 aria-hidden="true" />} />
              <span className="alo-game-name">
                <strong>{latestEntry.title}</strong>
                <small>{history(latestEntry.game) || latestEntry.description}</small>
              </span>
              <span className="alo-game-play" aria-hidden="true">
                <Play />
              </span>
            </Link>
          </section>
        )}
        <section aria-labelledby="alo-games-library-title">
          <h2 id="alo-games-library-title">Alo-Spiele</h2>
          <div className="alo-game-filters">
            <div role="group" aria-label="Spielesammlung">
              {(Object.keys(shelves) as Array<keyof typeof shelves>).map((id) => (
                <button
                  type="button"
                  className="min-h-11 rounded-full bg-muted px-3 text-xs aria-pressed:bg-foreground aria-pressed:text-background"
                  key={id}
                  aria-pressed={shelf === id}
                  onClick={() => {
                    setShelf(id);
                    setDetailsGame(null);
                  }}
                >
                  {shelves[id]}
                </button>
              ))}
            </div>
            <select
              aria-label="Steuerung filtern"
              className="min-h-11 rounded-full bg-muted px-3 text-xs"
              value={inputFilter}
              onChange={(event) => {
                setInputFilter(event.target.value as GameInputFilter);
                setDetailsGame(null);
              }}
            >
              {GAME_INPUT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.id === "all" ? "Jede Steuerung" : option.label}
                </option>
              ))}
            </select>
          </div>
          <p role="status" className={ordered.length ? "sr-only" : "px-2 py-1 text-sm"}>
            {ordered.length} {ordered.length === 1 ? "Spiel" : "Spiele"}
            {!ordered.length && " · Wähle eine andere Sammlung oder Steuerung."}
          </p>
          {accountId && (shelf === "favorites" || favoriteSync !== "local") && (
            <div className="px-2 py-1 text-xs text-muted-foreground">
              <p role="status">
                {favoriteSync === "synced"
                  ? "Spielfavoriten im Konto gespeichert"
                  : favoriteSync === "pending"
                    ? "Spielfavoriten · Abgleich ausstehend"
                    : favoriteSync === "conflict"
                      ? "Spielfavoriten: Geräte- oder Kontostand prüfen."
                      : "Spielfavoriten · bisher lokal bestätigt"}
              </p>
              {favoriteSync === "conflict" && (
                <div className="mt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3"
                    onClick={() =>
                      setFavoriteMessage(
                        resolveGameFavoritesConflict(accountId, true)
                          ? ""
                          : "Gerätefavoriten nicht übernommen.",
                      )
                    }
                  >
                    Gerätefavoriten behalten
                  </button>
                  <button
                    type="button"
                    className="min-h-11 rounded-xl border px-3"
                    onClick={() =>
                      setFavoriteMessage(
                        resolveGameFavoritesConflict(accountId, false)
                          ? ""
                          : "Kontofavoriten nicht geladen.",
                      )
                    }
                  >
                    Kontofavoriten laden
                  </button>
                </div>
              )}
              {hasGameFavoritesBackup(accountId) && favoriteSync !== "pending" && (
                <button
                  type="button"
                  className="mt-1 min-h-11 rounded-xl border px-3"
                  onClick={() =>
                    setFavoriteMessage(
                      restoreGameFavoritesBackup(accountId)
                        ? "Lokale Favoritensicherung wiederhergestellt."
                        : "Sicherung nicht wiederhergestellt.",
                    )
                  }
                >
                  Favoritensicherung wiederherstellen
                </button>
              )}
            </div>
          )}
          {favoriteMessage && (
            <p role="status" className="px-2 py-1 text-xs text-muted-foreground">
              {favoriteMessage}
            </p>
          )}
          <ul className="alo-game-shelf">
            {ordered.map((entry) => {
              const Icon = catalogIcons[entry.game] ?? Gamepad2;
              const favorite = (gameExtras.favorites ?? []).includes(entry.game);
              return (
                <li key={entry.game}>
                  <div className="alo-game-card">
                    <Link to="/games" search={{ game: entry.game }}>
                      <GameCover id={entry.game} fallback={<Icon aria-hidden="true" />} />
                      <span className="alo-game-name">
                        <strong>{entry.title}</strong>
                        <small>{history(entry.game) || entry.description}</small>
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="alo-game-info"
                      aria-label={`Infos zu ${entry.title}`}
                      aria-expanded={detailsGame === entry.game}
                      aria-controls={`alo-game-info-${entry.game}`}
                      onClick={() => setDetailsGame(detailsGame === entry.game ? null : entry.game)}
                    >
                      <Info aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="alo-game-star"
                      aria-label={
                        favorite
                          ? `${entry.title} aus Spielfavoriten entfernen`
                          : `${entry.title} als Spielfavorit merken`
                      }
                      aria-pressed={favorite}
                      onClick={() => toggleFavorite(entry.game)}
                    >
                      <Star aria-hidden="true" />
                    </button>
                  </div>
                  <section
                    id={`alo-game-info-${entry.game}`}
                    aria-label={`Steuerung und Spielmodi für ${entry.title}`}
                    hidden={detailsGame !== entry.game}
                    className="alo-game-details"
                  >
                    <strong>{entry.title}</strong>
                    <p>{entry.description}</p>
                    <p className="font-medium">{entry.inputs.map(gameInputLabel).join(" · ")}</p>
                    <p className="text-muted-foreground">{entry.instructions}</p>
                    <p>{entry.modes}</p>
                  </section>
                </li>
              );
            })}
            {shelf === "all" && inputFilter === "all" && (
              <li>
                <div className="alo-game-card">
                  <Link to="/gta6">
                    <GameCover id="gta6" fallback={<CarFront aria-hidden="true" />} />
                    <span className="alo-game-name">
                      <strong>GTA VI Hub</strong>
                      <small>Garage, Karte und Sammlung</small>
                    </span>
                  </Link>
                </div>
              </li>
            )}
          </ul>
        </section>
        <AxoBakeryLinks />
        {accountId && (
          <section aria-labelledby="alo-games-challenges-title">
            <h2 id="alo-games-challenges-title">Eigene Challenges</h2>
            <GameChallenges
              key={accountId}
              accountId={accountId}
              games={GAMES}
              counts={gameExtras.sessionCounts}
            />
          </section>
        )}
      </nav>
    </main>
  );
}

function GamesPlayer({ selectedGame }: { selectedGame: PrivateGameId }) {
  const edgeToEdge = selectedGame === "neonhain-city-drive";
  const [viewportHost, setViewportHost] = useState<HTMLElement | null>(null);
  const gameFrameRef = useRef<HTMLIFrameElement>(null);
  const roomFrameEpoch = useRef(0);
  const [roomMenuTarget, setRoomMenuTarget] = useState<HTMLDivElement | null>(null);
  const getRoomFrame = useCallback(() => gameFrameRef.current?.contentWindow ?? null, []);
  const getRoomFrameEpoch = useCallback(() => roomFrameEpoch.current, []);
  useEffect(() => {
    setViewportHost(document.body);
  }, []);

  const { user } = Route.useRouteContext();
  const { state: accessState, status: accessStatus, hasAccess } = usePrivateGameAccess(user.id);
  const [loadState, setLoadState] = useState<GameLoadState | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const gameShellRef = useRef<HTMLElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    setMenuOpen(false);
    menuTrigger.current?.focus();
  };
  const quick = useQuickMenu(user.id, "/games");
  /** Mira lies above the page, so a game in fullscreen or in motion steps back first. */
  async function askMira() {
    gameFrameRef.current?.contentWindow?.postMessage({ type: "alo:neonhain:pause" }, "*");
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    closeMenu();
    if (menuTrigger.current) quick.show("mira", menuTrigger.current);
  }
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenFailed, setFullscreenFailed] = useState(false);
  const currentLoad =
    loadState?.userId === user.id && loadState.game === selectedGame ? loadState : null;
  const currentDocument =
    currentLoad?.status === "loaded" &&
    isCurrentPrivateGameDocument(currentLoad, user.id, selectedGame, accessState)
      ? currentLoad.document
      : null;

  const autoSave = useNeonhainAutosave(
    user.id,
    edgeToEdge && hasAccess ? currentDocument : null,
    gameFrameRef,
    menuOpen,
  );
  useKupferkernProgress(user.id, selectedGame === "kupferkern" && !!currentDocument, gameFrameRef);
  useChessMatch(user.id, selectedGame === "chess" && !!currentDocument, gameFrameRef);

  // The dock belongs to menus only: during a drive a stray tap must not end it.
  const [screen, setScreen] = useState<NeonhainScreen>("intro");
  useEffect(() => {
    setScreen("intro");
    if (!edgeToEdge || !currentDocument) return;
    const receive = (event: MessageEvent) => {
      const next = readNeonhainScreen(event, gameFrameRef.current?.contentWindow ?? null);
      if (next) setScreen(next);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [edgeToEdge, currentDocument]);

  const audio = useRef<ReturnType<typeof createNeonhainAudio> | null>(null);
  const audioVolume = useRef(0.55);
  const audioLastCue = useRef(-Infinity);
  const [soundOn, setSoundOn] = useState(false);
  const [soundVolume, setSoundVolume] = useState(55);
  const [soundError, setSoundError] = useState(false);

  function publishSoundState(enabled: boolean) {
    gameFrameRef.current?.contentWindow?.postMessage(
      { type: "alo:neonhain:audio-config:v1", enabled },
      "*", // The sandboxed srcdoc has an opaque origin; this carries only a boolean.
    );
  }

  useEffect(() => {
    if (!edgeToEdge || !currentDocument) return;
    function receive(event: MessageEvent) {
      if (!audio.current || document.hidden) return;
      const cue = readNeonhainAudio(event, gameFrameRef.current?.contentWindow ?? null);
      const now = performance.now();
      // One-shot effects may follow a steady cue at once; the frame cannot flood either.
      if (!cue || now - audioLastCue.current < (cue.fx ? 20 : 50)) return;
      audioLastCue.current = now;
      audio.current.update(cue, audioVolume.current);
    }
    const hide = () => {
      if (document.hidden) audio.current?.mute();
    };
    window.addEventListener("message", receive);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("message", receive);
      document.removeEventListener("visibilitychange", hide);
      const sound = audio.current;
      audio.current = null;
      if (sound) void sound.context.close().catch(() => {});
      setSoundOn(false);
    };
  }, [edgeToEdge, currentDocument]);

  // Figures and wall pictures are too large for the game document. The sandboxed frame has
  // no network access of its own, so this page fetches the package and hands it over.
  useEffect(() => {
    if (!edgeToEdge || !currentDocument) return;
    const loading = new AbortController();
    async function receive(event: MessageEvent) {
      const frame = gameFrameRef.current?.contentWindow ?? null;
      if (!isNeonhainArtRequest(event, frame)) return;
      try {
        const response = await fetch(cityArtUrl, { signal: loading.signal });
        if (!response.ok) return;
        const buffer = await response.arrayBuffer();
        if (gameFrameRef.current?.contentWindow !== frame) return;
        frame?.postMessage({ type: "alo:neonhain:art:v1", buffer }, "*", [buffer]);
      } catch {
        // Without the package the game keeps its drawn figures and plain walls.
      }
    }
    window.addEventListener("message", receive);
    return () => {
      loading.abort();
      window.removeEventListener("message", receive);
    };
  }, [edgeToEdge, currentDocument]);

  async function toggleSound() {
    if (audio.current) {
      const current = audio.current;
      audio.current = null;
      current.mute();
      publishSoundState(false);
      setSoundOn(false);
      void current.context.close().catch(() => {});
      return;
    }
    let ctx: AudioContext | undefined;
    try {
      setSoundError(false);
      ctx = new AudioContext();
      const sound = createNeonhainAudio(ctx);
      audio.current = sound;
      await ctx.resume();
      if (audio.current !== sound) return;
      if (ctx.state !== "running") throw new Error("Audio is not available");
      audioLastCue.current = -Infinity;
      publishSoundState(true);
      setSoundOn(true);
    } catch {
      if (!ctx || audio.current?.context === ctx) {
        audio.current = null;
        setSoundOn(false);
        setSoundError(true);
      }
      if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
    }
  }

  // Alo 1.222 + 1.223: Zuletzt gespielt + Session-Zähler (gerätelokal,
  // gezählt nur beim echten Ladeerfolg des Spiels).
  const accountId = user.is_anonymous ? null : user.id;
  const ownerEpoch = getAloOwnerEpoch();
  const [gameExtras, setGameExtras] = useState<GameExtrasStore>(() =>
    accountId ? readEngagement("game-extras", accountId) : emptyGameExtras(),
  );
  const lastCountedLoad = useRef<GameLoadState | null>(null);
  const [gameStatsError, setGameStatsError] = useState(false);
  useEffect(() => {
    if (!selectedGame || !currentDocument || !currentLoad) {
      lastCountedLoad.current = null;
      return;
    }
    if (lastCountedLoad.current === currentLoad) return;
    lastCountedLoad.current = currentLoad;
    if (!accountId || getAloOwner() !== accountId || getAloOwnerEpoch() !== ownerEpoch) return;
    const current = readEngagement("game-extras", accountId);
    const next = startGameSession(current, selectedGame);
    const saved = writeEngagement("game-extras", accountId, next);
    setGameStatsError(!saved);
    if (saved) setGameExtras(next);
  }, [selectedGame, currentDocument, currentLoad, accountId, ownerEpoch]);
  const loadFailed = currentLoad?.status === "failed";
  useEffect(() => {
    const syncFullscreen = () => {
      const active = document.fullscreenElement === gameShellRef.current;
      setIsFullscreen(active);
      if (active) setFullscreenFailed(false);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);
  useEffect(() => {
    let active = true;
    if (!selectedGame || !hasAccess) {
      setLoadState(null);
      return () => {
        active = false;
      };
    }
    const requestGame = selectedGame;
    const requestUserId = user.id;
    const requestRevision = accessState.revision;
    setLoadState({
      game: requestGame,
      userId: requestUserId,
      revision: requestRevision,
      status: "loading",
    });
    void getPrivateGameDocument({ data: { game: requestGame } })
      .then((document) => {
        if (active) {
          setLoadState({
            game: requestGame,
            userId: requestUserId,
            revision: requestRevision,
            document,
            status: "loaded",
          });
        }
      })
      .catch(() => {
        if (active) {
          setLoadState({
            game: requestGame,
            userId: requestUserId,
            revision: requestRevision,
            status: "failed",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [accessState.revision, hasAccess, loadAttempt, selectedGame, user.id]);
  const currentEntry = GAMES.find((entry) => entry.game === selectedGame);
  const title = currentEntry?.title ?? "Alo-Spiel";
  const navigationActions = (
    <div className="alo-game-tools-group">
      <Link
        to="/games"
        search={{}}
        aria-label="Zur Spieleübersicht"
        title="Spieleübersicht"
        className="alo-game-tool"
      >
        <Grid2X2 aria-hidden="true" />
      </Link>
      {selectedGame && hasAccess && (
        <button
          type="button"
          aria-label={isFullscreen ? "Vollbildmodus verlassen" : "Spiel im Vollbildmodus öffnen"}
          aria-pressed={isFullscreen}
          title={isFullscreen ? "Vollbildmodus verlassen" : "Vollbild"}
          onClick={() => {
            setFullscreenFailed(false);
            void toggleGameFullscreen(gameShellRef.current, document).then((success) => {
              setFullscreenFailed(!success);
            });
          }}
          className="alo-game-tool"
        >
          {isFullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          <span>{isFullscreen ? "Vollbild verlassen" : "Vollbild"}</span>
        </button>
      )}
      <Link to="/" aria-label="Zur Alo-Startseite" className="alo-game-tool">
        <Home aria-hidden="true" />
        <span>Start</span>
      </Link>
    </div>
  );
  const showDock =
    accessStatus === "denied" ||
    loadFailed ||
    (edgeToEdge && (screen === "intro" || screen === "ended"));
  const showsDocument =
    Boolean(currentDocument) &&
    accessStatus !== "checking" &&
    accessStatus !== "denied" &&
    !loadFailed;
  const player = (
    <main
      data-game-full-bleed="true"
      data-game-dock={showDock || undefined}
      data-game-running={showsDocument || undefined}
      data-alo-game-settings-shell="true"
      ref={gameShellRef}
      onKeyDown={(event) => {
        if (menuOpen && event.key === "Escape") closeMenu();
      }}
      className="alo-games-page fixed inset-0 z-50 h-dvh w-screen overflow-hidden"
    >
      {accessStatus === "checking" ? (
        <div role="status" className="alo-game-notice">
          <LoaderCircle data-loading aria-hidden="true" />
          <p>Anmeldung wird geprüft …</p>
        </div>
      ) : accessStatus === "denied" ? (
        <section className="alo-game-notice" role="alert">
          <LockKeyhole aria-hidden="true" />
          <h1>Spielzugriff nicht verfügbar</h1>
          <p>Der Zugriff wurde nicht bestätigt. Bitte versuche es erneut.</p>
          <div>
            <Link to="/games" search={{}} className="alo-game-action">
              Alle Spiele
            </Link>
          </div>
        </section>
      ) : loadFailed ? (
        <section className="alo-game-notice" role="alert">
          <Gamepad2 aria-hidden="true" />
          <h1>{title} lässt sich gerade nicht laden</h1>
          <p>Prüfe deine Verbindung und versuche es noch einmal.</p>
          <div>
            <button
              type="button"
              data-main
              className="alo-game-action"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Erneut versuchen
            </button>
            <Link to="/games" search={{}} className="alo-game-action">
              Alle Spiele
            </Link>
          </div>
        </section>
      ) : currentDocument ? (
        <iframe
          key={user.id + ":" + selectedGame}
          ref={gameFrameRef}
          title={title}
          srcDoc={currentDocument}
          onLoad={
            edgeToEdge
              ? () => {
                  roomFrameEpoch.current += 1;
                  publishSoundState(soundOn);
                }
              : undefined
          }
          sandbox="allow-scripts"
          inert={edgeToEdge && autoSave?.restoring === true}
          referrerPolicy="no-referrer"
          className="alo-game-frame block h-full min-h-0 w-full border-0"
        />
      ) : (
        <div className="alo-game-notice" aria-live="polite">
          <LoaderCircle data-loading aria-hidden="true" />
          <p>{title} wird geladen …</p>
        </div>
      )}
      {currentDocument && hasAccess && currentLoad?.status === "loaded" && (
        <PrivateGameSettingsBridge
          key={user.id + ":" + selectedGame + ":" + currentLoad.revision}
          userId={user.id}
          game={selectedGame}
          title={title}
          frame={gameFrameRef}
        />
      )}
      {edgeToEdge && currentDocument && hasAccess && (
        <NeonhainPhotoExport key={user.id} frame={gameFrameRef} />
      )}
      {edgeToEdge && hasAccess && (neonhainRoomPreviewEnabled || neonhainRoomPilotEnabled) && (
        <Suspense fallback={null}>
          <NeonhainRoomPanel
            owner={user.id}
            guest={user.is_anonymous !== false}
            enabled={neonhainRoomPreviewEnabled || neonhainRoomPilotEnabled}
            pilot={neonhainRoomPilotEnabled}
            availability={neonhainRoomPilotEnabled ? requestNeonhainPilotAvailability : undefined}
            target={roomMenuTarget}
            request={requestNeonhainRoom}
            getFrame={getRoomFrame}
            getFrameEpoch={getRoomFrameEpoch}
          />
        </Suspense>
      )}
      <div className="alo-game-tools">
        <button
          ref={menuTrigger}
          type="button"
          aria-label={edgeToEdge ? "Neonhain-Menü" : "Seitenmenü öffnen"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="alo-game-tool"
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        {selectedGame === "chess" && showsDocument && hasAccess && (
          <button
            type="button"
            className="alo-game-tool"
            aria-label="Stockfish Fotoanalyse öffnen"
            onClick={() => setAnalysisOpen(true)}
          >
            <Crown aria-hidden="true" />
            <span>Analyse</span>
          </button>
        )}
        {!edgeToEdge && !menuOpen && navigationActions}
      </div>
      {selectedGame === "chess" && showsDocument && hasAccess && analysisOpen && (
        <Suspense
          fallback={
            <div role="status" className="alo-game-notice">
              Analyse wird geladen …
            </div>
          }
        >
          <ChessPhotoAnalysis
            key={user.id}
            userId={user.id}
            onClose={() => setAnalysisOpen(false)}
          />
        </Suspense>
      )}
      {edgeToEdge && autoSave?.restoring && !menuOpen && (
        <p
          role="status"
          className="absolute bottom-20 left-1/2 z-[65] w-[min(92vw,24rem)] -translate-x-1/2 rounded-2xl bg-foreground p-3 text-center text-sm text-background"
        >
          {autoSave.message} Bitte warte auf deinen gespeicherten Stand.
        </p>
      )}
      {edgeToEdge && autoSave?.error && !menuOpen && (
        <button
          className="absolute bottom-20 left-1/2 z-[65] w-[min(92vw,24rem)] -translate-x-1/2 rounded-2xl bg-foreground p-3 text-sm text-background"
          type="button"
          onClick={() => setMenuOpen(true)}
        >
          {autoSave.message} Menü öffnen
        </button>
      )}
      {fullscreenFailed && (
        <p
          role="alert"
          className="absolute bottom-20 left-1/2 z-[65] w-[min(92vw,24rem)] -translate-x-1/2 rounded-2xl bg-foreground px-4 py-3 text-center text-sm text-background"
        >
          Vollbild ist in diesem Browser oder auf diesem Gerät nicht verfügbar.
        </p>
      )}
      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="Menü schließen"
            onClick={closeMenu}
            className="alo-game-menu-backdrop"
          />
          <HomeAppMenuSidebar
            ariaLabel="Alo-Spiele"
            className="alo-game-menu absolute bottom-0 left-0 top-0 z-[80]"
          >
            <header>
              <h2>{edgeToEdge ? "Neonhain" : "Spiele"}</h2>
              <button
                type="button"
                autoFocus
                aria-label="Spieleauswahl schließen"
                onClick={closeMenu}
                className="alo-game-tool"
              >
                <X aria-hidden="true" />
              </button>
            </header>
            {currentEntry && currentDocument && hasAccess && (
              <details className="mx-3 my-2 rounded-xl border p-3 text-sm">
                <summary className="cursor-pointer">Steuerung · {currentEntry.title}</summary>
                <p className="my-2">{currentEntry.inputs.map(gameInputLabel).join(" · ")}</p>
                <p>{currentEntry.instructions}</p>
                <p className="mt-2">{currentEntry.modes}</p>
              </details>
            )}
            {/* The same order in every game: the game itself, sound, Mira, then leaving. */}
            <div className="alo-game-menu-actions">
              {edgeToEdge && currentDocument && hasAccess && (
                <>
                  <p role="status" className="alo-game-menu-note">
                    {autoSave?.message} Lokal alle 10 Sekunden und vor dem Spielwechsel. Beim
                    nächsten Start wird der letzte Stand geladen.
                  </p>
                  {autoSave && !autoSave.restoring && (
                    <NeonhainSaveControls key={user.id} userId={user.id} frame={gameFrameRef} />
                  )}
                  {(neonhainRoomPreviewEnabled || neonhainRoomPilotEnabled) &&
                    user.is_anonymous === false &&
                    autoSave &&
                    !autoSave.restoring &&
                    !autoSave.restoreFailed && <div ref={setRoomMenuTarget} />}
                  {autoSave?.restoreFailed && (
                    <button
                      type="button"
                      className="alo-game-action"
                      onClick={() => {
                        if (
                          screen !== "intro" &&
                          !window.confirm(
                            "Der geschützte alte Stand bleibt erhalten. Der aktuelle ungespeicherte Spielverlauf geht beim erneuten Laden verloren. Erneut laden?",
                          )
                        ) {
                          return;
                        }
                        closeMenu();
                        setLoadAttempt((attempt) => attempt + 1);
                      }}
                    >
                      Geschützten Spielstand erneut laden
                    </button>
                  )}
                </>
              )}
              {edgeToEdge && currentDocument && (
                <button
                  className="alo-game-action"
                  data-main
                  type="button"
                  onClick={() => {
                    gameFrameRef.current?.contentWindow?.postMessage(
                      { type: "alo:neonhain:pause" },
                      "*",
                    );
                    closeMenu();
                  }}
                >
                  Pause &amp; Garage
                </button>
              )}
              {edgeToEdge && currentDocument && (
                <div className="grid gap-2">
                  <button
                    className="alo-game-action"
                    type="button"
                    aria-pressed={soundOn}
                    onClick={() => void toggleSound()}
                  >
                    Spielton {soundOn ? "ausschalten" : "einschalten"}
                  </button>
                  {soundOn && (
                    <label>
                      Lautstärke: {soundVolume} %
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={soundVolume}
                        onChange={(event) => {
                          const value = Number(event.currentTarget.value);
                          audioVolume.current = value / 100;
                          if (!value) audio.current?.mute();
                          setSoundVolume(value);
                        }}
                      />
                    </label>
                  )}
                  {soundError && (
                    <p role="status" className="alo-game-menu-note">
                      Spielton konnte nicht gestartet werden.
                    </p>
                  )}
                </div>
              )}
              {!edgeToEdge && currentDocument && (
                <p className="alo-game-menu-note">Ton: Dieses Spiel hat keinen Ton.</p>
              )}
              {currentDocument && !user.is_anonymous && (
                <button
                  className="alo-game-action"
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => void askMira()}
                >
                  Mira fragen
                </button>
              )}
              {navigationActions}
            </div>
            {gameStatsError && (
              <p role="status" className="alo-game-menu-note">
                Spielstatistik konnte nicht gespeichert werden.
              </p>
            )}
            {hasLegacyEngagement("game-extras") && (
              <p className="alo-game-menu-note">
                Alte geräteweite Spielstatistiken werden nicht übernommen.
              </p>
            )}
            <nav aria-label="Spiel wechseln">
              {GAMES.map((entry) => {
                const Icon = catalogIcons[entry.game] ?? Gamepad2;
                const history = [
                  formatLastPlayed(gameExtras, entry.game),
                  formatSessionCount(gameExtras, entry.game),
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Link
                    key={entry.game}
                    to="/games"
                    search={{ game: entry.game }}
                    onClick={() => setMenuOpen(false)}
                    aria-current={selectedGame === entry.game ? "page" : undefined}
                  >
                    <AloArtwork id={entry.game} fallback={<Icon aria-hidden="true" />} />
                    <span>
                      <strong>{entry.title}</strong>
                      <small>{entry.description}</small>
                      {history && <small>{history}</small>}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </HomeAppMenuSidebar>
        </>
      )}
      {showDock && (
        <div className="alo-game-dock">
          <AloMobileShell userId={user.id} library={false} pathname="/games">
            {null}
          </AloMobileShell>
        </div>
      )}
    </main>
  );
  // A transformed Alo card can otherwise turn a fixed game into an inset viewport.
  return (
    <>
      {viewportHost ? createPortal(player, viewportHost) : player}
      {quick.dialog}
    </>
  );
}
