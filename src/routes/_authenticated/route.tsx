import { ALO_PUBLIC_BACKEND } from "../../integrations/supabase/publicBackendConfig";
import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { showFrame } from "@/lib/rewards";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getMiraAccountKeyStatus } from "@/lib/mira-account-keys.functions";
import { startAccountPreferenceSync } from "@/lib/account-preferences-sync";
import { getProviderMemoryRevision, setProviderVaultStatus } from "@/lib/ai-provider-memory";
import { supabase } from "@/integrations/supabase/client";
import { useNotifications } from "@/hooks/useNotifications";
import { getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { isAloRouteSessionCurrent, resolveAloRouteSession } from "@/lib/alo-auth-session";
import { useWarmParts } from "@/components/alo/lazy-part";
import { frequentPageParts } from "@/lib/frequent-pages";
import { recordAccountAppVisit } from "@/lib/account-app-usage";
import { getAloStartRedirect } from "@/lib/alo-start-page";
import { hasAloDock } from "@/lib/alo-area-dock";
import { safeNext } from "@/lib/safe-next";
import {
  AloWorkspace,
  TutorialOverlay,
  HomeAppAccountSync,
} from "@/components/alo/background-parts";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import { asMiraMemorySupabase, syncMiraMemoryNotes } from "@/lib/mira-memory-sync";
import { PostfachProvider } from "@/components/postfach/PostfachProvider";
import { CallProvider } from "@/components/calls/CallProvider";
import { AppNavigation } from "@/components/TopNav";
import { AloMobileShell } from "@/components/alo/AloMobileShell";
import { AloStartFrame } from "@/components/alo/AloStartFrame";
import { applyNavigationVisibility, getNavigationVisible } from "@/lib/navigation-layout";
import "@/alo-mobile.css";
import "@/alo-header-layout.css";
import { useDisplayedPathname } from "@/hooks/useDisplayedPage";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // The backend still validates the JWT and enforces RLS. The client gate
    // must not restore a session that changed while getSession was pending.
    const session = await resolveAloRouteSession(async () => {
      const { data, error } = await supabase.auth.getSession();
      return error ? null : (data.session?.user ?? null);
    });
    if (!session)
      throw redirect({ to: "/auth", search: { next: safeNext(location.href) }, replace: true });
    const entry = getAloStartRedirect(location.pathname);
    if (entry) throw redirect({ href: entry, replace: true });
    return session;
  },
  component: AuthenticatedLayout,
  pendingComponent: AloStartFrame,
  // The frame is already there when the code arrives; holding it longer would only delay the page.
  pendingMinMs: 0,
});

function AuthenticatedLayout() {
  const { user, ownerEpoch } = Route.useRouteContext();
  useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (!isAloRouteSessionCurrent(user.id, ownerEpoch)) {
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Konto wird aktualisiert …
      </p>
    );
  }
  return <CurrentAuthenticatedLayout key={ownerEpoch} />;
}

function CurrentAuthenticatedLayout() {
  const { user, ownerEpoch } = Route.useRouteContext();
  const loadAccountKeys = useServerFn(getMiraAccountKeyStatus);
  useNotifications(user.id);
  const isGuest = user.is_anonymous === true;
  const pathname = useDisplayedPathname();
  const router = useRouter();
  const [frequent] = useState(() => frequentPageParts(router, pathname));
  useWarmParts(frequent);
  const lastUsageVisit = useRef<string | null>(null);
  useEffect(() => {
    showFrame(user.id);
    return () => showFrame(null);
  }, [user.id]);
  useEffect(() => {
    lastUsageVisit.current = recordAccountAppVisit(lastUsageVisit.current, user.id, pathname);
  }, [user.id, pathname]);
  const gameOpen = useRouterState({
    select: (s) => Boolean((s.matches.at(-1)?.search as { game?: unknown } | undefined)?.game),
  });
  const library = pathname === "/areas";
  const useAloDock = hasAloDock(pathname, gameOpen);
  const content = (
    <div className="alo-module-surface">
      <AloErrorBoundary key={pathname} section="Diese Seite">
        <Outlet />
      </AloErrorBoundary>
    </div>
  );

  useEffect(() => {
    applyNavigationVisibility(getNavigationVisible());
  }, []);

  useEffect(() => {
    if (isGuest) return;
    void syncMiraMemoryNotes(user.id, asMiraMemorySupabase(supabase));
    const reconnect = () => {
      void syncMiraMemoryNotes(user.id, asMiraMemorySupabase(supabase));
    };
    window.addEventListener("online", reconnect);
    const stop = startAccountPreferenceSync(user.id);
    return () => {
      window.removeEventListener("online", reconnect);
      stop();
    };
  }, [user.id, isGuest, ownerEpoch]);
  useEffect(() => {
    if (isGuest || ALO_PUBLIC_BACKEND.backend !== "supabase") return;
    let cancelled = false;
    let inFlight = false;
    const refresh = () => {
      if (cancelled || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      const revision = getProviderMemoryRevision();
      void loadAccountKeys({ data: { expectedUserId: user.id } })
        .then((status) => {
          if (
            !cancelled &&
            isAloRouteSessionCurrent(user.id, ownerEpoch) &&
            revision === getProviderMemoryRevision()
          )
            setProviderVaultStatus(user.id, status);
        })
        .catch(() => {
          /* An unavailable vault must not block other Alo features. */
        })
        .finally(() => {
          inFlight = false;
        });
    };
    refresh();
    // Update the shared daily limit after midnight, and when returning to Alo.
    const timer = window.setInterval(refresh, 300000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user.id, isGuest, ownerEpoch, loadAccountKeys]);

  return (
    <PostfachProvider key={user.id} userId={user.id} isGuest={isGuest}>
      <CallProvider userId={user.id} isGuest={isGuest} hasIsland={useAloDock}>
        <div className="authenticated-shell alo-no-global-header min-h-[100dvh]">
          {useAloDock ? (
            <AloMobileShell key={user.id} userId={user.id} library={library} pathname={pathname}>
              {content}
            </AloMobileShell>
          ) : (
            <>
              <AppNavigation />
              {content}
            </>
          )}
          <AloWorkspace userId={user.id} />
          {!isGuest && <HomeAppAccountSync userId={user.id} />}
          <TutorialOverlay userId={user.id} autoStart />
        </div>
      </CallProvider>
    </PostfachProvider>
  );
}
