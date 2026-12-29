import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, Search, ShieldCheck, X } from "lucide-react";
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
  writeMarketplaceInterests,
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
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [userId]);
  const changeInterest = (id: MarketplaceInterest) => {
    const storage = interestStorage();
    const next = toggleMarketplaceInterest(readMarketplaceInterests(storage, userId), id);
    if (!writeMarketplaceInterests(storage, userId, next)) {
      setInterestError(true);
      return;
    }
    setInterests(next);
    setInterestError(false);
  };
  const watchlistSummary = useRef<HTMLElement>(null);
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
  const isGame = (plugin: MarketplacePluginManifest) => plugin.action.type === "open-game";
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
    size: "md" | "lg" | "cover";
  }) => {
    const Icon = MARKETPLACE_ICON_COMPONENTS[plugin.icon];
    return (
      <AloArtwork
        id={Object.hasOwn(officialArtwork, plugin.id) ? officialArtwork[plugin.id] : "custom-icon"}
        className={
          size === "cover"
            ? "alo-marketplace-artwork alo-marketplace-artwork-cover"
            : size === "lg"
              ? "alo-marketplace-artwork alo-marketplace-artwork-lg"
              : "alo-marketplace-artwork shrink-0"
        }
        fallback={<Icon aria-hidden="true" />}
      />
    );
  };

  const CarouselCard = ({ plugin }: { plugin: MarketplacePluginManifest }) => (
    <button
      type="button"
      onClick={() => showDetails(plugin.id)}
      className="alo-marketplace-card flex w-36 shrink-0 flex-col items-start gap-2.5 rounded-2xl p-1 text-left transition hover:bg-card/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-40"
    >
      <AppIcon plugin={plugin} size="md" />
      <span className="w-full min-w-0">
        <span className="block truncate text-sm font-semibold">{plugin.name}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {CATEGORY_LABELS[plugin.category]} · {plugin.publisher}
        </span>
      </span>
    </button>
  );

  const canStart = (pluginId: string) =>
    ready && isInstalled(pluginId) && installState.enabledPluginIds.includes(pluginId);
  const rowAction =
    "inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground";

  // Called as a function, not as <ListRow>: a component defined in here would be built anew with
  // every change, and the keyboard focus would be lost when the details close.
  const ListRow = ({
    plugin,
    inWatchlist = false,
  }: {
    plugin: MarketplacePluginManifest;
    inWatchlist?: boolean;
  }) => (
    <div
      key={plugin.id}
      className="alo-marketplace-list-row store-row flex min-w-0 max-w-full items-center gap-3 rounded-2xl px-1 py-2 transition hover:bg-card/70 sm:gap-4 sm:px-2"
    >
      <button
        type="button"
        aria-label={`${plugin.name}. Details öffnen`}
        aria-describedby={`alo-store-${inWatchlist ? "wish-" : ""}${plugin.id}`}
        onClick={() => showDetails(plugin.id)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:gap-4"
      >
        <AppIcon plugin={plugin} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{plugin.name}</span>
          <span
            id={`alo-store-${inWatchlist ? "wish-" : ""}${plugin.id}`}
            className="mt-0.5 line-clamp-2 text-xs text-muted-foreground"
          >
            {isInstalled(plugin.id) && !canStart(plugin.id) ? "Noch nicht aktiviert · " : ""}
            {marketplaceTagline(plugin)}
          </span>
        </span>
      </button>
      {inWatchlist ? (
        <button
          type="button"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border focus-visible:outline focus-visible:outline-current"
          aria-label={`Von Merkliste entfernen: ${plugin.name}`}
          onClick={() => {
            toggleMerken(plugin.id);
            watchlistSummary.current?.focus();
          }}
        >
          <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" />
        </button>
      ) : plugin.action.type === "navigate" &&
        isBuiltInMarketplaceApp(plugin) &&
        !DETAILS_FIRST.has(plugin.id) ? (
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
      ) : (
        <button
          type="button"
          onClick={() => showDetails(plugin.id)}
          aria-label={`Details zu ${plugin.name} ansehen`}
          className={rowAction}
        >
          Ansehen
        </button>
      )}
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
      <nav
        className="alo-marketplace-categories grid grid-cols-2 gap-1 lg:hidden"
        aria-label="Marketplace-Kategorien"
      >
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
          <details className="alo-catalog-disclosure group min-w-0 max-w-full rounded-2xl border border-border px-3 py-1">
            <summary className="flex min-h-11 min-w-0 flex-wrap cursor-pointer items-center justify-between gap-2 text-sm font-semibold focus-visible:outline focus-visible:outline-current">
              Meine Interessen
              <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {interests.length ? `${interests.length} gewählt` : "Optional"}
                <ChevronDown
                  className="h-4 w-4 shrink-0 group-open:rotate-180"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div
              className="flex flex-wrap gap-2 pb-2"
              role="group"
              aria-label="Interessen für Empfehlungen"
            >
              {MARKETPLACE_INTERESTS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={interests.includes(id)}
                  onClick={() => changeInterest(id)}
                  className={`min-h-11 rounded-full border px-3 text-xs font-medium focus-visible:outline focus-visible:outline-current ${interests.includes(id) ? "border-foreground bg-foreground text-background" : "border-border text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="pb-2 text-xs text-muted-foreground">
              Deine Auswahl bleibt für dein Konto auf diesem Gerät. Nur noch nicht installierte
              passende Apps werden empfohlen.
            </p>
            {interestError && (
              <p role="status" className="pb-2 text-xs text-destructive">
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
      {userId && searchResults === null && !manageInstalled && activeCollection !== "friends" && (
        <details className="alo-catalog-disclosure group min-w-0 max-w-full rounded-2xl border border-border px-3 py-1">
          <summary
            ref={watchlistSummary}
            className="flex min-h-11 min-w-0 flex-wrap cursor-pointer items-center justify-between gap-2 text-sm font-semibold focus-visible:outline focus-visible:outline-current"
          >
            <span className="flex items-center gap-2">
              <Bookmark className="h-4 w-4" aria-hidden="true" />
              Merkliste
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {watchlistPlugins.length} gemerkt
              <ChevronDown className="h-4 w-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
            </span>
          </summary>
          {watchlistPlugins.length ? (
            <section className="space-y-1" aria-label="Gemerkte Apps">
              {watchlistPlugins.map((plugin) => ListRow({ plugin, inWatchlist: true }))}
            </section>
          ) : (
            <p className="px-1 py-3 text-xs text-muted-foreground">
              Merke Apps in ihren Details. Installierte Apps werden hier nicht angezeigt.
            </p>
          )}
          <p className="px-1 pb-2 text-xs text-muted-foreground">
            Nur für dein Konto auf diesem Gerät.
          </p>
        </details>
      )}
      {searchResults ? (
        <section className="space-y-1" aria-label="Suchergebnisse" aria-live="polite">
          <h2 className="px-1 pb-1 text-base font-bold">
            {resultCount > 0 ? `${resultCount} Treffer` : "Keine Treffer"}
          </h2>
          {searchResults.length > 0 && (
            <p className="px-1 pb-1 text-xs text-muted-foreground">
              {manageInstalled
                ? "Installierte und enthaltene Apps"
                : "Noch nicht installierte Apps"}
            </p>
          )}
          {searchResults.map((plugin) => ListRow({ plugin }))}
          {ownedResults.length > 0 && (
            <p className="px-1 pb-1 pt-3 text-xs text-muted-foreground">Schon in Alo</p>
          )}
          {ownedResults.map((plugin) => ListRow({ plugin }))}
          {resultCount === 0 && (
            <p className="rounded-2xl border border-dashed border-border bg-card/40 px-5 py-8 text-center text-sm text-muted-foreground">
              Keine Alo-App passt zu „{query}“. Versuche einen anderen Begriff.
            </p>
          )}
        </section>
      ) : (
        <>
          {sections.length > 0 ? (
            sections.map((section) => (
              <section key={section.title} className="space-y-1" aria-label={section.title}>
                <h2 className="px-1 pb-1 text-lg font-bold">{section.title}</h2>
                {section.plugins.map((plugin) => ListRow({ plugin }))}
              </section>
            ))
          ) : (
            <section
              className="rounded-2xl border border-dashed border-border bg-card/40 px-5 py-10 text-center"
              aria-live="polite"
            >
              {activeCollection === "friends" ? (
                userId ? (
                  <FriendAppSharesSection userId={userId} />
                ) : (
                  <>
                    <p className="text-base font-semibold">Noch keine Apps von Freunden</p>
                    <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                      Melde dich an, um Apps zu sehen, die deine Freunde geteilt haben.
                    </p>
                  </>
                )
              ) : personalRecommendations ? (
                <>
                  <p className="text-base font-semibold">Keine weiteren passenden Apps</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Für deine Interessen sind derzeit keine weiteren nicht installierten Apps
                    verfügbar. Du kannst die Auswahl ändern oder andere Bereiche entdecken.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-base font-semibold">Alles installiert</p>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                    Alle Apps dieser Kollektion sind bereits auf diesem Gerät installiert und
                    erscheinen dadurch nicht mehr im Marketplace.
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
          className="store-detail store-app-detail !fixed !left-0 !top-0 !z-[95] !m-0 !flex !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !gap-0 !overflow-y-auto !rounded-none !border-0 !p-0 !shadow-none"
        >
          {selected &&
            (() => {
              const installed = isInstalled(selected.id);
              const builtIn = isBuiltInMarketplaceApp(selected);
              const enabled = installState.enabledPluginIds.includes(selected.id);
              const confirmingRemoval = installed && !builtIn && removalTarget === selected.id;
              return (
                <section
                  key={selected.id}
                  className="mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col px-5 pb-8 pt-16 sm:px-8 sm:pt-20"
                >
                  <div className="store-identity flex flex-col items-center text-center">
                    <AppIcon plugin={selected} size="lg" />
                    <DialogTitle
                      tabIndex={-1}
                      ref={resetDetailPosition}
                      className="mt-4 text-2xl font-bold leading-tight sm:text-3xl"
                    >
                      {selected.name}
                    </DialogTitle>
                    <p className="mt-1 text-sm font-semibold text-primary">{selected.publisher}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {CATEGORY_LABELS[selected.category]} · Katalogfassung {selected.version}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {installed
                        ? "Installierte App-Fassung wird nicht separat gespeichert."
                        : "Die Katalogfassung beschreibt den Alo-Eintrag, nicht die Programmversion."}
                    </p>
                    {formatOpenCount(mpExtras, selected.id) && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatOpenCount(mpExtras, selected.id)}
                      </p>
                    )}
                  </div>
                  {userId && (
                    <details className="mt-4 rounded-2xl border border-border px-3 py-1">
                      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
                        Katalog-Versionshistorie
                      </summary>
                      {catalogHistory?.id === selected.id && catalogHistory.saved ? (
                        <>
                          {catalogHistory.entries.length > 1 ? (
                            <>
                              <ul className="space-y-2 pb-2 text-sm text-muted-foreground">
                                {getCatalogVersionChanges(
                                  catalogHistory.entries[1],
                                  catalogHistory.entries[0],
                                ).map((change) => (
                                  <li key={change}>{change}</li>
                                ))}
                              </ul>
                              {catalogHistory.entries[1].description !==
                                catalogHistory.entries[0].description && (
                                <div className="space-y-2 pb-2 text-xs text-muted-foreground">
                                  <p>
                                    <strong>Vorher:</strong> {catalogHistory.entries[1].description}
                                  </p>
                                  <p>
                                    <strong>Jetzt:</strong> {catalogHistory.entries[0].description}
                                  </p>
                                </div>
                              )}
                              <ol className="space-y-1 pb-2 text-xs text-muted-foreground">
                                {catalogHistory.entries.map((entry, index) => (
                                  <li key={entry.observedAt + ":" + index}>
                                    {entry.version} · hier gesehen am{" "}
                                    {new Date(entry.observedAt).toLocaleDateString("de-DE")}
                                  </li>
                                ))}
                              </ol>
                            </>
                          ) : (
                            <p className="pb-2 text-xs text-muted-foreground">
                              Bisher ist auf diesem Gerät nur diese Katalogfassung bekannt.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="pb-2 text-xs text-muted-foreground">
                          Lokale Versionshistorie ist noch nicht verfügbar oder konnte nicht
                          gespeichert werden.
                        </p>
                      )}
                      <p className="pb-2 text-xs text-muted-foreground">
                        Verglichen werden tatsächlich auf diesem Gerät gesehene Katalogangaben,
                        keine offiziellen Veröffentlichungstermine oder installierten
                        Programmversionen.
                      </p>
                    </details>
                  )}
                  {mpMessage && (
                    <p role="status" className="mt-3 text-center text-sm text-muted-foreground">
                      {mpMessage}
                    </p>
                  )}
                  <DialogDescription className="mt-5 text-base leading-relaxed text-foreground">
                    {selected.description}
                  </DialogDescription>
                  <section
                    className="mt-5 rounded-2xl border border-border/70 bg-card/60 p-4"
                    aria-label={`Berechtigungen für ${selected.name}`}
                  >
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                      <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Was diese
                      App verwendet
                    </h3>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                      {describeMarketplacePermissions(selected).map((permission) => (
                        <li key={permission}>{permission}</li>
                      ))}
                    </ul>
                  </section>
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                    Alo-Apps sind fest registrierte Funktionen. Installieren speichert deine Auswahl
                    lokal für dein Konto in diesem Browser; es wird kein ausführbarer Plugin-Code
                    geladen.
                  </p>
                  <section
                    className="alo-marketplace-preview mt-7"
                    aria-label={`Stilisierte Vorschau von ${selected.name} — keine echten Screenshots`}
                  >
                    <h3 className="text-sm font-bold">Vorschau</h3>
                    <div className="alo-marketplace-cover">
                      <AppIcon plugin={selected} size="cover" />
                    </div>
                    <p className="mt-2 px-1 text-[10px] text-muted-foreground">
                      Stilisierte Darstellung — Alo-Apps nutzen keine externen Screenshots.
                    </p>
                  </section>
                  {installed && !enabled && !builtIn && !confirmingRemoval && (
                    <p role="status" className="mt-6 text-center text-sm text-muted-foreground">
                      Installiert. Aktiviere die App, dann kannst du sie öffnen.
                    </p>
                  )}
                  {!confirmingRemoval && (
                    <div className="store-actions mt-6 flex flex-wrap gap-2 justify-center">
                      {builtIn && selected.action.type === "navigate" ? (
                        <a
                          href={selected.action.to}
                          onClick={openApp}
                          className="inline-flex min-h-12 items-center rounded-full bg-primary px-8 text-sm font-bold text-primary-foreground"
                        >
                          In Alo öffnen
                        </a>
                      ) : !installed ? (
                        <button
                          type="button"
                          disabled={!ready}
                          onClick={() => onInstall(selected.id, selected.name)}
                          className="min-h-12 rounded-full bg-primary px-8 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Installieren
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          {installed && enabled && (
                            <button
                              type="button"
                              onClick={() => openInstalled(selected.id)}
                              className="min-h-12 rounded-full bg-primary px-8 text-sm font-bold text-primary-foreground"
                            >
                              App öffnen
                            </button>
                          )}
                          <button
                            type="button"
                            aria-pressed={enabled}
                            disabled={!ready}
                            onClick={() => onToggle(selected.id, selected.name, enabled)}
                            className={`min-h-12 rounded-full px-6 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${enabled ? "border border-border text-muted-foreground" : "bg-primary text-primary-foreground"}`}
                          >
                            {enabled ? "Deaktivieren" : "Aktivieren"}
                          </button>
                          <button
                            type="button"
                            aria-pressed={isOnWatchlist(mpExtras, selected.id)}
                            onClick={() => toggleMerken(selected.id)}
                            className="min-h-12 rounded-full border border-border px-6 text-sm font-semibold text-muted-foreground"
                          >
                            <Bookmark aria-hidden="true" className="mr-1 inline h-4 w-4" />
                            {isOnWatchlist(mpExtras, selected.id) ? "Gemerkt" : "Merken"}
                          </button>
                          <button
                            type="button"
                            ref={removeButton}
                            disabled={!ready}
                            onClick={() => {
                              setRemovalTarget(selected.id);
                              setRemovalMessage(null);
                            }}
                            className="min-h-12 rounded-full border border-border px-6 text-sm font-semibold text-muted-foreground disabled:opacity-50"
                          >
                            Deinstallieren
                          </button>
                        </div>
                      )}
                      {!installed && (
                        <button
                          type="button"
                          className="rounded-full border border-border px-5 min-h-12 text-sm font-semibold"
                          aria-pressed={isOnWatchlist(mpExtras, selected.id)}
                          onClick={() => toggleMerken(selected.id)}
                        >
                          <Bookmark aria-hidden="true" className="mr-1 inline h-4 w-4" />
                          {isOnWatchlist(mpExtras, selected.id) ? "Gemerkt" : "Merken"}
                        </button>
                      )}
                    </div>
                  )}
                  {confirmingRemoval && (
                    <section
                      className="mt-4 rounded-2xl bg-card/60 p-4"
                      aria-labelledby="marketplace-removal-title"
                    >
                      <h3 id="marketplace-removal-title" className="text-sm font-bold">
                        {selected.name} aus dem Marketplace entfernen?
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        Entfernt nur die lokale Marketplace-Verknüpfung und ihre Aktivierung aus
                        diesem Browser. Alo-Kontodaten, gespeicherte Spielstände und persönliche
                        App-Inhalte werden dadurch nicht gelöscht.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold"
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
                          className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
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
                  {removalMessage && (
                    <p role="status" className="mt-2 text-sm">
                      {removalMessage}
                    </p>
                  )}
                  {similarApps.length > 0 && (
                    <section className="mt-7" aria-label={`Ähnliche Apps wie ${selected.name}`}>
                      <h3 className="text-sm font-bold">Ähnliche Apps</h3>
                      <div className="-mx-1 mt-3 flex gap-3 overflow-x-auto px-1 pb-1">
                        {similarApps.map((plugin) => (
                          <CarouselCard key={plugin.id} plugin={plugin} />
                        ))}
                      </div>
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
