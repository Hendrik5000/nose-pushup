import { saveAccountPreference, subscribeAccountPreference } from "@/lib/account-preferences-sync";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bookmark, Check, ChevronRight, Plus, Search, ShieldCheck, X } from "lucide-react";
import {
  countAppOpen,
  formatOpenCount,
  isOnWatchlist,
  toggleWatchlist,
  type MarketplaceExtrasStore,
} from "@/lib/extras-stores";
import {
  engagementKey,
  readEngagement,
  writeEngagement,
  hasLegacyEngagement,
} from "@/lib/private-engagement";
import {
  getMarketplaceCollectionPlugins,
  MARKETPLACE_COLLECTIONS,
  type MarketplaceCollectionId,
} from "@/lib/marketplace-collections";
import "./marketplace-compact.css";
import {
  getCatalogVersionChanges,
  observeCatalogVersion,
  type CatalogVersionSnapshot,
} from "@/lib/marketplace-version-history";
import {
  MARKETPLACE_INTERESTS,
  getInterestRecommendations,
  marketplaceInterestsKey,
  readMarketplaceInterests,
  toggleMarketplaceInterest,
  type MarketplaceInterest,
} from "@/lib/marketplace-interests";
import { useAloAppLink } from "@/hooks/useAloAppLink";
import { searchMarketplaceApps } from "@/lib/marketplace-search";
import { marketplaceTagline } from "@/lib/marketplace-taglines";
import {
  isBuiltInMarketplaceApp,
  marketplaceDisplayApps,
  marketplaceInstalledApps,
} from "@/lib/marketplace-availability";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { GameCover } from "@/components/games/GameCover";
import { MARKETPLACE_ICON_COMPONENTS } from "@/components/marketplace/MarketplaceIcon";
import { FriendAppSharesSection } from "@/components/marketplace/FriendAppSharesSection";
import {
  describeMarketplacePermissions,
  type MarketplaceCategory,
  type MarketplaceInstallState,
  type MarketplacePluginManifest,
} from "@/lib/marketplace";

const CATEGORY_LABELS = {
  app: "Alo-App",
  area: "Bereich",
  tool: "Werkzeug",
} satisfies Record<MarketplaceCategory, string>;

// Use original art only for known official catalog identities. Other entries
// retain the icon chosen by their author, even when they share a category.
const officialArtwork: Readonly<Record<string, string>> = {
  "alo-mira": "mira",
  "alo-nexus-chat": "nexus",
  "alo-health-app": "health",
  "alo-settings": "settings",
  "alo-training": "training",
  "alo-admin": "security",
  "alo-all-areas": "apps",
  "alo-workspace-tools": "tools",
  "alo-marketplace": "marketplace",
  "alo-smart-coach": "exercises",
  "alo-postfach": "postfach",
  "alo-grid-defense": "grid-defense",
  "alo-kupferkern": "kupferkern",
  "alo-sports": "sport",
  "alo-football": "sport",
  "alo-neon-starfighter": "neon-starfighter",
  "alo-health-overview": "health",
  "alo-training-programs": "programs",
  "alo-calisthenics": "calisthenics",
  "alo-running": "run",
  "alo-season": "season",
  "alo-battle": "battle",
  "alo-battle-league": "battle-league",
  "alo-leaderboard": "leaderboard",
  "alo-clubs": "clubs",
  "alo-alarm": "alarm",
  "alo-today": "today",
  "alo-quick-search": "search",
  "alo-quick-save": "capture",
  "alo-collections": "collections",
  "alo-shortcuts": "shortcuts",
  "alo-privacy": "privacy",
};

/** Neighbouring entries of the catalogue get clearly different colours, each always the same one. */
const artworkTurn = (plugin: MarketplacePluginManifest) =>
  (Object.keys(officialArtwork).indexOf(plugin.id) * 47) % 360;

type Props = Readonly<{
  plugins: readonly MarketplacePluginManifest[];
  installState: MarketplaceInstallState;
  ready: boolean;
  onInstall: (pluginId: string, name: string) => boolean;
  onToggle: (pluginId: string, name: string, enabled: boolean) => void;
  onRemove: (pluginId: string, name: string) => boolean;
  onOpen: (pluginId: string) => void;
  activeCollection: MarketplaceCollectionId;
  onCollectionChange: (collection: MarketplaceCollectionId) => void;
  /** Counts every choice of a collection, so choosing the current one again also ends a search. */
  collectionVisits: number;
  userId?: string | null;
}>;

const isGame = (plugin: MarketplacePluginManifest) => plugin.action.type === "open-game";

/** Pages without a direct "Öffnen": this very page, and one that most accounts may not enter. */
const DETAILS_FIRST = new Set(["alo-marketplace", "alo-admin"]);
function interestStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function resetDetailPosition(node: HTMLElement | null) {
  const dialog = node?.closest('[role="dialog"]');
  if (node && dialog?.scrollTop) {
    dialog.scrollTop = 0;
    node.focus({ preventScroll: true });
  }
}

export function MarketplaceCollectionSidebar({
  activeCollection,
  onSelect,
}: {
  activeCollection: MarketplaceCollectionId;
  onSelect: (collection: MarketplaceCollectionId) => void;
}) {
  return (
    <nav aria-label="Marketplace-Kategorien" className="store-collections space-y-2">
      <p className="px-3 text-xs font-semibold text-muted-foreground">Entdecken</p>
      <div className="space-y-1">
        {MARKETPLACE_COLLECTIONS.map((collection) => {
          const selected = activeCollection === collection.id;
          return (
            <button
              key={collection.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(collection.id)}
              className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-3 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${selected ? "border-primary/30 bg-primary/10 text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:bg-card/70 hover:text-foreground"}`}
            >
              <span>{collection.label}</span>
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${selected ? "bg-primary" : "bg-muted-foreground/30"}`}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function MarketplaceAppCatalog(props: Props) {
  return <AccountMarketplaceAppCatalog key={props.userId ?? "guest"} {...props} />;
}
function AccountMarketplaceAppCatalog({
  plugins,
  installState,
  ready,
  onInstall,
  onToggle,
  onRemove,
  onOpen,
  activeCollection,
  onCollectionChange,
  collectionVisits,
  userId = null,
}: Props) {
  const openApp = useAloAppLink();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [removalTarget, setRemovalTarget] = useState<string | null>(null);
  const [justInstalled, setJustInstalled] = useState<string | null>(null);
  const [removalMessage, setRemovalMessage] = useState<string | null>(null);
  const cancelRemovalButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (removalTarget) cancelRemovalButton.current?.focus();
  }, [removalTarget]);
  const [query, setQuery] = useState("");
  const [showInstalled, setShowInstalled] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  // Alo 1.220 + 1.221: Merkliste und ehrlicher Öffnungs-Zähler (gerätelokal).
  const [mpExtras, setMpExtras] = useState<MarketplaceExtrasStore>(() =>
    readEngagement("marketplace-extras", userId),
  );
  const [mpMessage, setMpMessage] = useState<string | null>(null);
  const [interests, setInterests] = useState<MarketplaceInterest[]>(() =>
    readMarketplaceInterests(interestStorage(), userId),
  );
  const [interestError, setInterestError] = useState(false);
  useEffect(() => {
    if (!userId) return;
    const key = marketplaceInterestsKey(userId);
    const refresh = () => setInterests(readMarketplaceInterests(interestStorage(), userId));
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) refresh();
    };
    const unsubscribe = subscribeAccountPreference(userId, "marketplace-interests", refresh);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    refresh();
    return () => {
      unsubscribe();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);
  const changeInterest = (id: MarketplaceInterest) => {
    const storage = interestStorage();
    const next = toggleMarketplaceInterest(readMarketplaceInterests(storage, userId), id);
    if (!userId || !saveAccountPreference(userId, "marketplace-interests", next)) {
      setInterestError(true);
      return;
    }
    setInterests(next);
    setInterestError(false);
  };
  const watchlistSummary = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!userId) return;
    const key = engagementKey("marketplace-extras", userId);
    const refresh = () => setMpExtras(readEngagement("marketplace-extras", userId));
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);
  useEffect(() => {
    setQuery("");
    setShowInstalled(false);
  }, [collectionVisits]);
  const detailOpener = useRef<Element | null>(null);
  const manageButton = useRef<HTMLButtonElement>(null);
  const showDetails = (id: string | null) => {
    if (id && !selectedId) detailOpener.current = document.activeElement;
    setRemovalTarget(null);
    setRemovalMessage(null);
    setMpMessage(null);
    setJustInstalled(null);
    setSelectedId(id);
  };
  const persistMpExtras = (next: MarketplaceExtrasStore) => {
    if (!userId || !writeEngagement("marketplace-extras", userId, next)) {
      setMpMessage(
        userId
          ? "Merkliste oder Aufrufzahl konnte nicht gespeichert werden."
          : "Bitte anmelden, um Apps zu merken.",
      );
      return false;
    }
    setMpExtras(next);
    return true;
  };
  const toggleMerken = (appId: string) => {
    const result = toggleWatchlist(readEngagement("marketplace-extras", userId), appId);
    if (typeof result === "string") {
      setMpMessage(result);
      return;
    }
    if (persistMpExtras(result)) setMpMessage(null);
  };
  useEffect(() => {
    if (removalTarget && !installState.installedPluginIds.includes(removalTarget))
      setRemovalTarget(null);
  }, [installState.installedPluginIds, removalTarget]);
  const installedIds = new Set(installState.installedPluginIds);
  const isInstalled = (pluginId: string) => installedIds.has(pluginId);
  const manageInstalled = showInstalled && activeCollection !== "friends";
  const discoveryPlugins = marketplaceDisplayApps(plugins, installedIds, false);
  const hiddenCount = plugins.length - discoveryPlugins.length;
  const availablePlugins = manageInstalled
    ? marketplaceInstalledApps(plugins, installedIds)
    : discoveryPlugins;
  const installedPlugins = marketplaceInstalledApps(plugins, installedIds);
  const personalRecommendations = activeCollection === "recommended" && interests.length > 0;
  const visiblePlugins = manageInstalled
    ? availablePlugins
    : personalRecommendations
      ? getInterestRecommendations(discoveryPlugins, interests)
      : // Preserve the existing curated suggestions until the user chooses interests.
        getMarketplaceCollectionPlugins(
          activeCollection === "recommended" ? plugins : availablePlugins,
          activeCollection,
        );
  const sections = (
    manageInstalled
      ? [{ title: "Installierte und enthaltene Apps", plugins: visiblePlugins }]
      : activeCollection === "official"
        ? [
            { title: "Spiele", plugins: visiblePlugins.filter(isGame) },
            { title: "Werkzeuge", plugins: visiblePlugins.filter((plugin) => !isGame(plugin)) },
          ]
        : [
            {
              title: activeCollection === "recommended" ? "Empfohlene Apps" : "Neu im Marketplace",
              plugins: visiblePlugins,
            },
          ]
  ).filter((section) => section.plugins.length > 0);
  const selected = plugins.find((plugin) => plugin.id === selectedId) ?? null;
  const [catalogHistory, setCatalogHistory] = useState<{
    id: string;
    entries: CatalogVersionSnapshot[];
    saved: boolean;
  } | null>(null);
  useEffect(() => {
    if (!selected || !userId) {
      setCatalogHistory(null);
      return;
    }
    const result = observeCatalogVersion(interestStorage(), userId, selected);
    setCatalogHistory({ id: selected.id, ...result });
  }, [selected, userId]);
  // Only still-available, not-installed apps; preserve the user's own saved order.
  const watchlistPlugins = mpExtras.watchlist.flatMap((id) => {
    const plugin = discoveryPlugins.find((entry) => entry.id === id);
    return plugin ? [plugin] : [];
  });
  const similarApps = selected
    ? availablePlugins
        .filter((plugin) => plugin.category === selected.category && plugin.id !== selected.id)
        .slice(0, 6)
    : [];
  const searchResults = searchMarketplaceApps(availablePlugins, query);
  // An app Alo already has is a result as well, not "Keine Treffer".
  const ownedResults = manageInstalled
    ? []
    : (searchMarketplaceApps(installedPlugins, query) ?? []);
  const resultCount = (searchResults?.length ?? 0) + ownedResults.length;
  const openInstalled = (pluginId: string) => {
    if (persistMpExtras(countAppOpen(readEngagement("marketplace-extras", userId), pluginId)))
      setMpMessage(null);
    onOpen(pluginId);
  };

  const AppIcon = ({
    plugin,
    size,
  }: {
    plugin: MarketplacePluginManifest;
    size: "md" | "cover";
  }) => {
    const Icon = MARKETPLACE_ICON_COMPONENTS[plugin.icon];
    if (size === "cover" && plugin.action.type === "open-game")
      return (
        <span className="alo-market-cover">
          <GameCover id={plugin.action.gameId} fallback={<Icon aria-hidden="true" />} />
        </span>
      );
    return (
      <span
        className={size === "cover" ? "alo-market-cover" : "alo-market-icon"}
        style={{ "--app-turn": artworkTurn(plugin) } as CSSProperties}
      >
        <AloArtwork
          id={
            Object.hasOwn(officialArtwork, plugin.id) ? officialArtwork[plugin.id] : "custom-icon"
          }
          className="alo-marketplace-artwork"
          fallback={<Icon aria-hidden="true" />}
        />
      </span>
    );
  };

  /** Games show their cover, everything else its coloured picture. The whole card opens the details. */
  const DiscoverCard = (plugin: MarketplacePluginManifest, index: number) => {
    const game = isGame(plugin);
    return (
      <li
        key={plugin.id}
        style={{ "--i": index, "--app-turn": artworkTurn(plugin) } as CSSProperties}
      >
        <button
          type="button"
          className={`alo-marketplace-card ${game ? "alo-market-game" : "alo-market-tile"}`}
          aria-label={`Details zu ${plugin.name} ansehen`}
          onClick={() => showDetails(plugin.id)}
        >
          <AppIcon plugin={plugin} size={game ? "cover" : "md"} />
          <span className="alo-market-name">
            <strong>{plugin.name}</strong>
            <small>{marketplaceTagline(plugin)}</small>
          </span>
        </button>
      </li>
    );
  };

  const canStart = (pluginId: string) =>
    ready && isInstalled(pluginId) && installState.enabledPluginIds.includes(pluginId);
  const rowAction =
    "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold";

  const startsDirectly = (plugin: MarketplacePluginManifest) =>
    plugin.action.type === "navigate" &&
    isBuiltInMarketplaceApp(plugin) &&
    !DETAILS_FIRST.has(plugin.id);

  // Called as a function, not as <ListRow>: a component defined in here would be built anew with
  // every change, and the keyboard focus would be lost when the details close.
  const ListRow = ({
    plugin,
    inWatchlist = false,
  }: {
    plugin: MarketplacePluginManifest;
    inWatchlist?: boolean;
  }) => (
    <div key={plugin.id} className="alo-marketplace-list-row">
      <button
        type="button"
        aria-label={`${plugin.name}. Details öffnen`}
        aria-describedby={`alo-store-${inWatchlist ? "wish-" : ""}${plugin.id}`}
        onClick={() => showDetails(plugin.id)}
        className="alo-market-row-main"
      >
        <AppIcon plugin={plugin} size="md" />
        <span className="alo-market-name">
          <strong>{plugin.name}</strong>
          <small id={`alo-store-${inWatchlist ? "wish-" : ""}${plugin.id}`}>
            {isInstalled(plugin.id) && !canStart(plugin.id) ? "Noch nicht aktiviert · " : ""}
            {marketplaceTagline(plugin)}
          </small>
        </span>
        {!inWatchlist && !startsDirectly(plugin) && !canStart(plugin.id) && (
          <ChevronRight className="alo-market-more" aria-hidden="true" />
        )}
      </button>
      {inWatchlist ? (
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border focus-visible:outline focus-visible:outline-current"
          aria-label={`Von Merkliste entfernen: ${plugin.name}`}
          onClick={() => {
            toggleMerken(plugin.id);
            // The list disappears with its last app; the search is the nearest thing that stays.
            (watchlistPlugins.length > 1
              ? watchlistSummary.current?.querySelector("summary")
              : searchInput.current
            )?.focus();
          }}
        >
          <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" />
        </button>
      ) : startsDirectly(plugin) && plugin.action.type === "navigate" ? (
        <a
          href={plugin.action.to}
          onClick={openApp}
          aria-label={`Öffnen: ${plugin.name}`}
          className={rowAction}
        >
          Öffnen
        </a>
      ) : canStart(plugin.id) ? (
        <button
          type="button"
          onClick={() => openInstalled(plugin.id)}
          aria-label={`Öffnen: ${plugin.name}`}
          className={rowAction}
        >
          Öffnen
        </button>
      ) : null}
    </div>
  );

  const title = (
    <div className="min-w-0">
      <h1>Marketplace</h1>
      <p>Apps und Spiele entdecken</p>
    </div>
  );

  // Do not briefly offer already installed apps while the personal install state is unknown.
  if (userId && !ready) {
    return (
      <>
        <header className="alo-marketplace-title">{title}</header>
        <p role="status" className="px-2 py-4 text-sm text-muted-foreground">
          Installationsstatus wird geladen oder ist derzeit nicht verfügbar.
        </p>
      </>
    );
  }

  return (
    <>
      <header className="alo-marketplace-title">
        {title}
        {hiddenCount > 0 && activeCollection !== "friends" && (
          <button
            type="button"
            ref={manageButton}
            className="alo-marketplace-install-filter"
            aria-pressed={manageInstalled}
            onClick={() => {
              setShowInstalled(!manageInstalled);
              setQuery("");
            }}
          >
            {manageInstalled ? "Apps entdecken" : "Installierte verwalten"}
          </button>
        )}
      </header>
      <form
        data-alo-marketplace-compact
        data-alo-field
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="alo-marketplace-search flex items-center gap-3 rounded-full border border-border bg-card px-4 shadow-sm"
      >
        <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={searchInput}
          type="search"
          autoComplete="off"
          maxLength={160}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Apps und Spiele suchen"
          aria-label="Apps und Spiele suchen"
          className="min-h-12 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              searchInput.current?.focus();
            }}
            aria-label="Suche zurücksetzen"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </form>
      <nav className="alo-marketplace-categories lg:hidden" aria-label="Marketplace-Kategorien">
        {MARKETPLACE_COLLECTIONS.map((collection) => (
          <button
            key={collection.id}
            type="button"
            aria-pressed={activeCollection === collection.id}
            onClick={() => onCollectionChange(collection.id)}
            className={`min-h-11 shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${activeCollection === collection.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card/70 text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}
          >
            {collection.label}
          </button>
        ))}
      </nav>

      {userId &&
        activeCollection === "recommended" &&
        !manageInstalled &&
        searchResults === null && (
          <details className="alo-catalog-disclosure">
            <AloDisclosureSummary
              title="Meine Interessen"
              meta={interests.length ? `${interests.length} gewählt` : "Optional"}
            />
            <div className="alo-market-chips" role="group" aria-label="Interessen für Empfehlungen">
              {MARKETPLACE_INTERESTS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={interests.includes(id)}
                  onClick={() => changeInterest(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="alo-market-note">
              Deine Auswahl wird lokal gespeichert und bei verfügbarer Konto-Synchronisierung
              abgeglichen. Nur noch nicht installierte passende Apps werden empfohlen.
            </p>
            {interestError && (
              <p role="status" className="alo-market-note text-[var(--danger-text)]">
                Auswahl konnte nicht gespeichert werden.
              </p>
            )}
          </details>
        )}
      {userId && hasLegacyEngagement("marketplace-extras") && (
        <p className="px-1 text-xs text-muted-foreground">
          Eine alte geräteweite Merkliste wird nicht automatisch übernommen.
        </p>
      )}
      {!selected && mpMessage && (
        <p role="status" className="px-1 text-xs text-muted-foreground">
          {mpMessage}
        </p>
      )}
      {watchlistPlugins.length > 0 &&
        searchResults === null &&
        !manageInstalled &&
        activeCollection !== "friends" && (
          <details ref={watchlistSummary} className="alo-catalog-disclosure">
            <AloDisclosureSummary title="Merkliste" meta={`${watchlistPlugins.length} gemerkt`} />
            <section className="alo-market-rows" aria-label="Gemerkte Apps">
              {watchlistPlugins.map((plugin) => ListRow({ plugin, inWatchlist: true }))}
            </section>
            <p className="alo-market-note">Nur für dein Konto auf diesem Gerät.</p>
          </details>
        )}
      {searchResults ? (
        <section className="alo-market-rows" aria-label="Suchergebnisse" aria-live="polite">
          <h2>{resultCount > 0 ? `${resultCount} Treffer` : "Keine Treffer"}</h2>
          {searchResults.length > 0 && (
            <p className="alo-market-note">
              {manageInstalled
                ? "Installierte und enthaltene Apps"
                : "Noch nicht installierte Apps"}
            </p>
          )}
          {searchResults.map((plugin) => ListRow({ plugin }))}
          {ownedResults.length > 0 && <p className="alo-market-note">Schon in Alo</p>}
          {ownedResults.map((plugin) => ListRow({ plugin }))}
          {resultCount === 0 && (
            <p className="alo-market-empty">
              Keine Alo-App passt zu „{query}“. Versuche einen anderen Begriff.
            </p>
          )}
        </section>
      ) : (
        <>
          {sections.length > 0 ? (
            sections.map((section) => (
              <section key={section.title} aria-label={section.title}>
                <h2>{section.title}</h2>
                {manageInstalled || activeCollection === "recommended" ? (
                  <div className="alo-market-rows">
                    {section.plugins.map((plugin) => ListRow({ plugin }))}
                  </div>
                ) : (
                  <ul
                    className={
                      section.plugins.every(isGame) ? "alo-market-shelf" : "alo-market-tiles"
                    }
                  >
                    {section.plugins.map(DiscoverCard)}
                  </ul>
                )}
              </section>
            ))
          ) : (
            <section className="alo-market-empty" aria-live="polite">
              {activeCollection === "friends" ? (
                userId ? (
                  <FriendAppSharesSection userId={userId} />
                ) : (
                  <>
                    <p className="alo-market-empty-title">Noch keine Apps von Freunden</p>
                    <p>Melde dich an, um Apps zu sehen, die deine Freunde geteilt haben.</p>
                  </>
                )
              ) : personalRecommendations ? (
                <>
                  <p className="alo-market-empty-title">Keine weiteren passenden Apps</p>
                  <p>
                    Für deine Interessen sind derzeit keine weiteren nicht installierten Apps
                    verfügbar. Du kannst die Auswahl ändern oder andere Bereiche entdecken.
                  </p>
                </>
              ) : (
                <>
                  <p className="alo-market-empty-title">Alles installiert</p>
                  <p>
                    Du hast alle Apps dieser Sammlung. Du findest sie unter „Installierte
                    verwalten“.
                  </p>
                </>
              )}
            </section>
          )}
        </>
      )}

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) showDetails(null);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            // A newly installed app has left this list; the button leads to where it is now.
            if (detailOpener.current?.isConnected || !manageButton.current) return;
            event.preventDefault();
            manageButton.current.focus();
          }}
          className="alo-market-sheet"
        >
          {selected &&
            (() => {
              const installed = isInstalled(selected.id);
              const builtIn = isBuiltInMarketplaceApp(selected);
              const enabled = installState.enabledPluginIds.includes(selected.id);
              const confirmingRemoval = installed && !builtIn && removalTarget === selected.id;
              const remembered = isOnWatchlist(mpExtras, selected.id);
              return (
                <section key={selected.id} className="alo-market-detail">
                  <div className="alo-market-hero">
                    <section
                      className="alo-marketplace-preview"
                      aria-label={`Stilisierte Vorschau von ${selected.name} — keine echten Screenshots`}
                    >
                      <AppIcon plugin={selected} size="cover" />
                    </section>
                    <header>
                      <DialogTitle tabIndex={-1} ref={resetDetailPosition}>
                        {selected.name}
                      </DialogTitle>
                      <p>{marketplaceTagline(selected)}</p>
                    </header>
                  </div>
                  <DialogDescription>{selected.description}</DialogDescription>
                  <section
                    className="alo-market-permissions"
                    aria-label={`Berechtigungen für ${selected.name}`}
                  >
                    <h3>
                      <ShieldCheck aria-hidden="true" /> Was diese App verwendet
                    </h3>
                    <ul>
                      {describeMarketplacePermissions(selected).map((permission) => (
                        <li key={permission}>{permission}</li>
                      ))}
                    </ul>
                  </section>
                  {confirmingRemoval && (
                    <section
                      className="alo-market-permissions"
                      aria-labelledby="marketplace-removal-title"
                    >
                      <h3 id="marketplace-removal-title">
                        {selected.name} aus dem Marketplace entfernen?
                      </h3>
                      <p>
                        Entfernt nur die lokale Marketplace-Verknüpfung und ihre Aktivierung aus
                        diesem Browser. Alo-Kontodaten, gespeicherte Spielstände und persönliche
                        App-Inhalte werden dadurch nicht gelöscht.
                      </p>
                      <div className="alo-market-buttons">
                        <button
                          type="button"
                          ref={cancelRemovalButton}
                          onClick={() => {
                            setRemovalTarget(null);
                            setRemovalMessage(null);
                            requestAnimationFrame(() => removeButton.current?.focus());
                          }}
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          disabled={!ready}
                          data-primary
                          onClick={() => {
                            if (onRemove(selected.id, selected.name)) {
                              setRemovalTarget(null);
                              setRemovalMessage(
                                "Marketplace-Verknüpfung entfernt. App-Inhalte bleiben erhalten.",
                              );
                            } else {
                              setRemovalMessage("Entfernen konnte nicht gespeichert werden.");
                            }
                          }}
                        >
                          Verknüpfung entfernen
                        </button>
                      </div>
                    </section>
                  )}
                  {(mpMessage || removalMessage) && (
                    <p role="status" className="alo-market-note">
                      {mpMessage ?? removalMessage}
                    </p>
                  )}
                  {!confirmingRemoval && (
                    <div className="alo-market-actions alo-market-buttons">
                      {builtIn && selected.action.type === "navigate" ? (
                        <a href={selected.action.to} onClick={openApp} data-primary>
                          In Alo öffnen
                        </a>
                      ) : !installed ? (
                        <button
                          type="button"
                          disabled={!ready}
                          data-primary
                          onClick={() => {
                            if (onInstall(selected.id, selected.name))
                              setJustInstalled(selected.id);
                          }}
                        >
                          <Plus aria-hidden="true" />
                          Installieren
                        </button>
                      ) : (
                        enabled && (
                          <button
                            type="button"
                            data-primary
                            data-new={justInstalled === selected.id || undefined}
                            onClick={() => openInstalled(selected.id)}
                          >
                            {justInstalled === selected.id && <Check aria-hidden="true" />}
                            App öffnen
                          </button>
                        )
                      )}
                      {installed && !builtIn && (
                        <>
                          <button
                            type="button"
                            aria-pressed={enabled}
                            data-primary={!enabled || undefined}
                            disabled={!ready}
                            onClick={() => onToggle(selected.id, selected.name, enabled)}
                          >
                            {enabled ? "Deaktivieren" : "Aktivieren"}
                          </button>
                          <button
                            type="button"
                            ref={removeButton}
                            disabled={!ready}
                            onClick={() => {
                              setRemovalTarget(selected.id);
                              setRemovalMessage(null);
                            }}
                          >
                            Deinstallieren
                          </button>
                        </>
                      )}
                      {!installed && !builtIn && (
                        <button
                          type="button"
                          aria-pressed={isOnWatchlist(mpExtras, selected.id)}
                          onClick={() => toggleMerken(selected.id)}
                        >
                          <Bookmark aria-hidden="true" />
                          {remembered ? "Gemerkt" : "Merken"}
                        </button>
                      )}
                    </div>
                  )}
                  <details className="alo-catalog-disclosure">
                    <AloDisclosureSummary title="Mehr zur App" meta={selected.publisher} />
                    <div className="alo-market-facts">
                      <p>
                        {CATEGORY_LABELS[selected.category]} · Katalogfassung {selected.version}
                      </p>
                      {formatOpenCount(mpExtras, selected.id) && (
                        <p>{formatOpenCount(mpExtras, selected.id)}</p>
                      )}
                      <p>
                        {installed
                          ? "Installierte App-Fassung wird nicht separat gespeichert."
                          : "Die Katalogfassung beschreibt den Alo-Eintrag, nicht die Programmversion."}
                      </p>
                      <p>
                        Alo-Apps sind fest registrierte Funktionen. Installieren speichert deine
                        Auswahl lokal für dein Konto in diesem Browser; es wird kein ausführbarer
                        Plugin-Code geladen.
                      </p>
                      <p>Stilisierte Darstellung — Alo-Apps nutzen keine externen Screenshots.</p>
                      {userId && (
                        <>
                          <h3>Katalog-Versionshistorie</h3>
                          {catalogHistory?.id === selected.id && catalogHistory.saved ? (
                            catalogHistory.entries.length > 1 ? (
                              <>
                                <ul>
                                  {getCatalogVersionChanges(
                                    catalogHistory.entries[1],
                                    catalogHistory.entries[0],
                                  ).map((change) => (
                                    <li key={change}>{change}</li>
                                  ))}
                                </ul>
                                {catalogHistory.entries[1].description !==
                                  catalogHistory.entries[0].description && (
                                  <>
                                    <p>
                                      <strong>Vorher:</strong>{" "}
                                      {catalogHistory.entries[1].description}
                                    </p>
                                    <p>
                                      <strong>Jetzt:</strong>{" "}
                                      {catalogHistory.entries[0].description}
                                    </p>
                                  </>
                                )}
                                <ol>
                                  {catalogHistory.entries.map((entry, index) => (
                                    <li key={entry.observedAt + ":" + index}>
                                      {entry.version} · hier gesehen am{" "}
                                      {new Date(entry.observedAt).toLocaleDateString("de-DE")}
                                    </li>
                                  ))}
                                </ol>
                              </>
                            ) : (
                              <p>Bisher ist auf diesem Gerät nur diese Katalogfassung bekannt.</p>
                            )
                          ) : (
                            <p>
                              Lokale Versionshistorie ist noch nicht verfügbar oder konnte nicht
                              gespeichert werden.
                            </p>
                          )}
                          <p>
                            Verglichen werden tatsächlich auf diesem Gerät gesehene Katalogangaben,
                            keine offiziellen Veröffentlichungstermine oder installierten
                            Programmversionen.
                          </p>
                        </>
                      )}
                    </div>
                  </details>
                  {similarApps.length > 0 && (
                    <section aria-label={`Ähnliche Apps wie ${selected.name}`}>
                      <h3>Ähnliche Apps</h3>
                      <ul
                        className={
                          similarApps.every(isGame) ? "alo-market-shelf" : "alo-market-tiles"
                        }
                      >
                        {similarApps.map(DiscoverCard)}
                      </ul>
                    </section>
                  )}
                </section>
              );
            })()}
        </DialogContent>
      </Dialog>
    </>
  );
}
