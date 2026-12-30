import { BlockEditor } from "@/components/marketplace/BlockEditor";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { startAccountPreferenceSync } from "@/lib/account-preferences-sync";
import { AloHomeLink } from "@/components/AloHomeLink";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { HomeAppMenuLayout } from "@/components/HomeAppMenuLayout";
import { StandaloneAppShell } from "@/components/StandaloneAppShell";
import {
  MarketplaceAppCatalog,
  MarketplaceCollectionSidebar,
} from "@/components/marketplace/MarketplaceAppCatalog";
import { MarketplaceCustomApps } from "@/components/marketplace/MarketplaceCustomApps";
import { MiraPersonalAppsPanel } from "@/components/mira/MiraPersonalAppsPanel";
import { getAdminAreaAccess } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { getMiraPersonalAppIdFromHash } from "@/lib/mira-personal-apps";
import {
  disableMarketplacePlugin,
  EMPTY_MARKETPLACE_INSTALL_STATE,
  enableMarketplacePlugin,
  getEnabledMarketplaceAction,
  isMarketplaceAdminAccessGranted,
  isMarketplaceAdminForUser,
  installMarketplacePlugin,
  loadMarketplaceInstallState,
  MARKETPLACE_CATALOG,
  marketplaceInstallStorageKey,
  removeMarketplacePlugin,
  saveMarketplaceInstallState,
  type MarketplaceInstallState,
} from "@/lib/marketplace";
import type { MarketplaceCollectionId } from "@/lib/marketplace-collections";

export const Route = createFileRoute("/marketplace")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Marketplace — Alo" },
      {
        name: "description",
        content:
          "Kuratierte, lokal installierbare Alo-Erweiterungen – Katalog auch ohne Anmeldung.",
      },
    ],
  }),
  component: MarketplacePage,
});

type AccountMarketplaceState = {
  userId: string;
  state: MarketplaceInstallState;
};

function MarketplacePage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState(true);
  const ownerEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    let active = true;
    let authVersion = 0;
    const requestVersion = authVersion;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active || authVersion !== requestVersion) return;
        setUserId(data.session?.user?.id ?? null);
        setIsGuest(data.session?.user?.is_anonymous !== false);
        setSessionChecked(true);
      })
      .catch(() => {
        if (active && authVersion === requestVersion) setSessionChecked(true);
      });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      authVersion += 1;
      setUserId(session?.user?.id ?? null);
      setIsGuest(session?.user?.is_anonymous !== false);
      setSessionChecked(true);
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userId || isGuest || getAloOwner() !== userId) return;
    return startAccountPreferenceSync(userId);
  }, [userId, isGuest, ownerEpoch]);

  if (userId && getAloOwner() !== userId) {
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Konto wird aktualisiert …
      </p>
    );
  }
  if (!userId) {
    return (
      <StandaloneAppShell>
        <MarketplaceGuestView sessionChecked={sessionChecked} />
      </StandaloneAppShell>
    );
  }
  return (
    <StandaloneAppShell>
      <MarketplaceContent key={userId} userId={userId} />
    </StandaloneAppShell>
  );
}

function useMarketplaceCollection() {
  const [choice, setChoice] = useState<{ id: MarketplaceCollectionId; visits: number }>({
    id: "official",
    visits: 0,
  });
  return {
    activeCollection: choice.id,
    collectionVisits: choice.visits,
    setActiveCollection: useCallback(
      (id: MarketplaceCollectionId) => setChoice(({ visits }) => ({ id, visits: visits + 1 })),
      [],
    ),
  };
}

function MarketplaceGuestView({ sessionChecked }: { sessionChecked: boolean }) {
  const { activeCollection, collectionVisits, setActiveCollection } = useMarketplaceCollection();

  return (
    <HomeAppMenuLayout
      className="alo-marketplace-main"
      sidebar={
        <MarketplaceCollectionSidebar
          activeCollection={activeCollection}
          onSelect={setActiveCollection}
        />
      }
      sidebarClassName="hidden lg:block"
    >
      {sessionChecked ? (
        <MarketplaceAppCatalog
          plugins={MARKETPLACE_CATALOG}
          installState={EMPTY_MARKETPLACE_INSTALL_STATE}
          ready={false}
          onInstall={() => false}
          onToggle={() => {}}
          onRemove={() => false}
          onOpen={() => {}}
          activeCollection={activeCollection}
          onCollectionChange={setActiveCollection}
          collectionVisits={collectionVisits}
        />
      ) : (
        <p className="text-center text-xs text-muted-foreground" role="status">
          Marketplace wird geladen …
        </p>
      )}
      <section className="alo-market-join" aria-label="Anmelden">
        <p>
          <strong>Apps installieren und öffnen</strong>
          Dafür brauchst du dein Alo-Konto. Ansehen kannst du alles auch so.
        </p>
        <Link to="/auth" className="alo-market-join-link">
          Zur Anmeldung
        </Link>
      </section>
      <AloHomeLink className="self-start" />
    </HomeAppMenuLayout>
  );
}

function MarketplaceContent({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const initialOpenMiraAppId =
    typeof window === "undefined" ? null : getMiraPersonalAppIdFromHash(window.location.hash);
  const { activeCollection, collectionVisits, setActiveCollection } = useMarketplaceCollection();
  const [adminAccess, setAdminAccess] = useState<{ userId: string; isAdmin: boolean } | null>(null);
  const isMarketplaceAdmin = isMarketplaceAdminForUser(adminAccess, userId);
  const [accountState, setAccountState] = useState<AccountMarketplaceState | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const state =
    accountState?.userId === userId ? accountState.state : EMPTY_MARKETPLACE_INSTALL_STATE;
  const ready = accountState?.userId === userId && !storageError;

  useEffect(() => {
    let active = true;
    void getAdminAreaAccess()
      .then((access) => {
        if (active) setAdminAccess({ userId, isAdmin: isMarketplaceAdminAccessGranted(access) });
      })
      .catch(() => {
        if (active) setAdminAccess({ userId, isAdmin: false });
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    const load = () => {
      try {
        setAccountState({
          userId,
          state: loadMarketplaceInstallState(window.localStorage, userId),
        });
        setStorageError(null);
      } catch {
        setAccountState(null);
        setStorageError("Der lokale Marketplace-Speicher ist in diesem Browser nicht verfügbar.");
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === marketplaceInstallStorageKey(userId)) load();
    };

    load();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userId]);

  const persist = (next: MarketplaceInstallState, message: string) => {
    try {
      saveMarketplaceInstallState(window.localStorage, userId, next);
      setAccountState({ userId, state: next });
      setStorageError(null);
      setStatus(message);
      return true;
    } catch {
      setStorageError("Änderung nicht gespeichert. Bitte prüfe den lokalen Browserspeicher.");
      setStatus("");
      return false;
    }
  };

  const onInstall = (pluginId: string, name: string) => {
    try {
      // The permissions were on the screen before the tap, so the app is ready right away.
      return persist(
        enableMarketplacePlugin(installMarketplacePlugin(state, pluginId), pluginId),
        `${name} ist installiert und startbereit.`,
      );
    } catch {
      setStatus("Dieses Alo-Plugin kann nicht installiert werden.");
      return false;
    }
  };

  const onToggle = (pluginId: string, name: string, enabled: boolean) => {
    try {
      const next = enabled
        ? disableMarketplacePlugin(state, pluginId)
        : enableMarketplacePlugin(state, pluginId);
      persist(next, `${name} wurde ${enabled ? "deaktiviert" : "aktiviert"}.`);
    } catch {
      setStatus("Diese Plugin-Änderung ist nicht verfügbar.");
    }
  };

  const onRemove = (pluginId: string, name: string) => {
    try {
      return persist(
        removeMarketplacePlugin(state, pluginId),
        `${name} wurde aus dem Marketplace entfernt.`,
      );
    } catch {
      setStatus("Dieses Alo-Plugin kann nicht entfernt werden.");
      return false;
    }
  };

  const onOpenPlugin = (pluginId: string) => {
    const action = getEnabledMarketplaceAction(state, pluginId);
    if (!action) return;
    if (action.type === "navigate") {
      void navigate({ to: action.to as never });
    } else if (action.type === "open-game") {
      void navigate({ to: "/games", search: { game: action.gameId } });
    } else {
      window.dispatchEvent(new CustomEvent("alo-open", { detail: action.toolId }));
    }
  };

  return (
    <HomeAppMenuLayout
      className="alo-marketplace-main"
      sidebar={
        <MarketplaceCollectionSidebar
          activeCollection={activeCollection}
          onSelect={setActiveCollection}
        />
      }
      sidebarClassName="hidden lg:block"
    >
      <MarketplaceAppCatalog
        plugins={MARKETPLACE_CATALOG}
        installState={state}
        ready={ready}
        onInstall={onInstall}
        onToggle={onToggle}
        onRemove={onRemove}
        onOpen={onOpenPlugin}
        activeCollection={activeCollection}
        onCollectionChange={setActiveCollection}
        collectionVisits={collectionVisits}
        userId={userId}
      />

      {storageError && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          {storageError}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>

      {isMarketplaceAdmin && <MarketplaceCustomApps userId={userId} isAdmin={isMarketplaceAdmin} />}

      <MiraPersonalAppsPanel userId={userId} initialOpenAppId={initialOpenMiraAppId} />
      <BlockEditor key={userId} owner={userId} />

      {!ready && !storageError && (
        <p className="text-center text-xs text-muted-foreground" role="status">
          Lokaler Installationsstatus wird geladen …
        </p>
      )}

      <details className="alo-catalog-disclosure">
        <AloDisclosureSummary title="Woher die Apps kommen" />
        <div className="alo-market-facts">
          <p>
            Welche Apps du installierst, merkt sich nur dieser Browser. Deine eigenen Mira-Apps
            gehören zu deinem Konto.
          </p>
          <p>
            Alle Apps hier stammen von Alo. Eigene Apps für alle veröffentlichen können nur Admins.
          </p>
        </div>
      </details>
      <AloHomeLink className="self-start" />
    </HomeAppMenuLayout>
  );
}
