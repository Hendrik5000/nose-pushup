import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useNotifications } from "@/hooks/useNotifications";
import { setAloOwner } from "@/lib/alo-store";
import { recordAccountAppVisit } from "@/lib/account-app-usage";
import { getAloStartRedirect } from "@/lib/alo-start-page";
import { authRedirectHref } from "@/lib/safe-next";
import { AloWorkspace } from "@/components/alo/AloWorkspace";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import { TutorialOverlay } from "@/components/tutorial/TutorialOverlay";
import { asMiraMemorySupabase, syncMiraMemoryNotes } from "@/lib/mira-memory-sync";
import { PostfachProvider } from "@/components/postfach/PostfachProvider";
import { CallProvider } from "@/components/calls/CallProvider";
import { AppNavigation } from "@/components/TopNav";
import { AloMobileShell } from "@/components/alo/AloMobileShell";
import { applyNavigationVisibility, getNavigationVisible } from "@/lib/navigation-layout";
import "@/alo-mobile.css";
import "@/alo-header-layout.css";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // This is a client-side UI gate. getUser() performs a network request on
    // every navigation; the backend still validates the JWT and enforces RLS.
    let user = null;
    try {
      const { data, error } = await supabase.auth.getSession();
      if (!error) user = data.session?.user ?? null;
    } catch {
      // If refreshing an expired session needs the network, show sign-in
      // instead of letting a transient fetch failure break route loading.
    }
    if (!user) throw redirect({ href: authRedirectHref(location.href) });
    const entry = getAloStartRedirect(location.pathname);
    if (entry) throw redirect({ href: entry, replace: true });
    setAloOwner(user.id);
    return { user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  useNotifications(user.id);
  const isGuest = user.is_anonymous === true;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastUsageVisit = useRef<string | null>(null);
  useEffect(() => {
    lastUsageVisit.current = recordAccountAppVisit(lastUsageVisit.current, user.id, pathname);
  }, [user.id, pathname]);
  const library = pathname === "/areas";
  const useAloDock =
    pathname === "/ai" ||
    library ||
    pathname === "/chat" ||
    pathname === "/gta6" ||
    pathname === "/clubs" ||
    pathname === "/alarm";
  const content = (
    <div className="alo-module-surface">
      <AloErrorBoundary section="Diese Seite">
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
  }, [user.id, isGuest]);

  return (
    <PostfachProvider key={user.id} userId={user.id} isGuest={isGuest}>
      <CallProvider userId={user.id} isGuest={isGuest}>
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
          <TutorialOverlay userId={user.id} autoStart />
        </div>
      </CallProvider>
    </PostfachProvider>
  );
}
