import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  ScriptOnce,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { aloArea, installTouch } from "@/lib/alo-alive";

import { Toaster } from "@/components/ui/sonner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { GlobalAlarmMonitor } from "@/components/AlarmMonitor";
import { NewYearEvent } from "@/components/NewYearEvent";
import { MiraPointerOverlay } from "@/components/mira/MiraPointerOverlay";
import { setActiveMiraRouter } from "@/lib/mira-computer-use";
import { watchTextFields } from "@/lib/grow-fields";
import { watchOpenChoices } from "@/lib/open-choices";
import { watchViewport } from "@/lib/viewport-height";
import appCss from "../styles.css?url";
import sportCss from "../sport.css?url";
import communityReferenceCss from "../community-reference.css?url";
import healthReferenceCss from "../health-reference.css?url";
import aiReferenceCss from "../ai-reference.css?url";
import aiResponsiveCss from "../ai-responsive.css?url";
import adaptiveLayoutCss from "../adaptive-layout.css?url";
import aloVisualRefreshCss from "../alo-visual-refresh.css?url";
import aloSitewideRedesignCss from "../alo-sitewide-redesign.css?url";
import studioCss from "../studio.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { installGlobalErrorReporting } from "@/lib/error-reports";
import { applyTheme, CANVAS, getStoredTheme, getStoredThemeMode, isThemeId } from "@/lib/theme";
import {
  applyA11yPrefsToDocument,
  DEFAULT_A11Y_PREFS,
  normalizeA11yPrefs,
} from "@/lib/alo-preferences";
import { applyEffects, watchScrollPace } from "@/lib/alo-effects";
import { readLocal } from "@/lib/local-store";
import { applyAccountTheme } from "@/lib/theme-choice";
import { applyMenuAccent, getStoredMenuAccent, MENU_ACCENT_STORAGE_KEY } from "@/lib/menu-accent";
import { applyDesignStyle, getStoredDesignStyle } from "@/lib/design-style";
import { applyNavigationLayout, getStoredNavigationLayout } from "@/lib/navigation-layout";
import { useDisplayedPathname } from "@/hooks/useDisplayedPage";
import { skipToContent } from "@/lib/skip-to-content";
import { clearProviderStorage, clearSensitiveClientStorage } from "@/lib/sensitive-storage";
import { clearProviderMemory } from "@/lib/ai-provider-memory";
import { observeAloAuthSession } from "@/lib/alo-auth-session";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { isDynamicImportFetchError } from "@/lib/module-load-error";
import { runReportedTask } from "@/lib/reported-task";
import { pageFiles, startScript } from "@/lib/start-script";
import { hasAloStartDock } from "@/lib/alo-area-dock";
import clientChunks from "virtual:alo-client-chunks";
function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="studio-recovery max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Seite nicht gefunden</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Diese Seite gibt es nicht oder sie wurde verschoben.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Zur Startseite
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const moduleLoadError = isDynamicImportFetchError(error);
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="studio-recovery max-w-md text-center" role="alert">
        <div className="studio-disconnect" aria-hidden="true">
          !
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {moduleLoadError
            ? "App-Dateien konnten nicht geladen werden"
            : "Diese Seite konnte nicht geladen werden"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {moduleLoadError
            ? "Die Verbindung oder App-Version ist möglicherweise veraltet. Prüfe die Verbindung und lade Alo bei Bedarf neu. Nicht gespeicherte Eingaben können dabei verloren gehen."
            : "Es ist ein Fehler aufgetreten. Lade die Seite neu oder gehe zurück zur Startseite."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (moduleLoadError) {
                window.location.reload();
                return;
              }
              if (retrying) return;
              setRetrying(true);
              setRetryFailed(false);
              void runReportedTask(
                async () => {
                  await router.invalidate();
                  reset();
                },
                (failure) => {
                  setRetryFailed(true);
                  reportLovableError(failure, { boundary: "route_recovery" });
                },
              ).then(() => setRetrying(false));
            }}
            disabled={retrying}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {moduleLoadError
              ? "App aktualisieren"
              : retrying
                ? "Wird erneut geladen …"
                : "Erneut versuchen"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Zur Startseite
          </a>
        </div>
        {retryFailed && (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            Erneutes Laden fehlgeschlagen. Prüfe deine Verbindung oder versuche es später erneut.
          </p>
        )}
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        // Android shrinks the page for its keyboard, so what sits at the bottom stays above it.
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "Alo — All in one" },
      {
        name: "description",
        content: "Alo vereint Training, Mira für Alltag und Wissen sowie Nexus Chat.",
      },
      { name: "theme-color", content: CANVAS.dark },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Alo" },
      { name: "author", content: "Lovable" },

      { property: "og:title", content: "Alo — All in one" },
      {
        property: "og:description",
        content: "Alo vereint Training, Mira für Alltag und Wissen sowie Nexus Chat.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "Alo — All in one" },
      {
        name: "twitter:description",
        content: "Alo vereint Training, Mira für Alltag und Wissen sowie Nexus Chat.",
      },
      {
        property: "og:image",
        content: "/alo-brand.jpg",
      },
      {
        name: "twitter:image",
        content: "/alo-brand.jpg",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/alo-icon-192.png" },
      { rel: "apple-touch-icon", href: "/alo-apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" },
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: sportCss },
      { rel: "stylesheet", href: communityReferenceCss },
      { rel: "stylesheet", href: healthReferenceCss },
      { rel: "stylesheet", href: aiReferenceCss },
      { rel: "stylesheet", href: aiResponsiveCss },
      { rel: "stylesheet", href: adaptiveLayoutCss },
      { rel: "stylesheet", href: aloVisualRefreshCss },
      { rel: "stylesheet", href: aloSitewideRedesignCss },
      { rel: "stylesheet", href: studioCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/** Server only: `ScriptOnce` writes it into the page and renders nothing in the browser. */
function StartScript() {
  const router = useRouter();
  if (!router.ssr || typeof window !== "undefined") return null;
  const { pathname, search } = router.state.location;
  const page = pageFiles(router, pathname, clientChunks);
  const login = pageFiles(router, "/auth", clientChunks);
  const dock = hasAloStartDock(pathname, Boolean((search as { game?: unknown }).game));
  return <ScriptOnce>{startScript(page, login, dock)}</ScriptOnce>;
}

function RootShell({ children }: { children: ReactNode }) {
  return (
    // The start script sets the saved colours on this element before React takes over.
    <html lang="de" suppressHydrationWarning>
      <head>
        <StartScript />
        <HeadContent />
      </head>
      <body>
        {/* Alo 1.239: Skip-Link für Tastaturnutzung, Ziel ist das Hauptinhalts-Element. */}
        <a href="#alo-hauptinhalt" className="alo-skip-link" onClick={skipToContent}>
          Zum Inhalt springen
        </a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  setActiveMiraRouter(router);
  const pathname = useDisplayedPathname();
  const inAccountArea = useRouterState({
    select: (state) => state.matches.some((match) => match.routeId === "/_authenticated"),
  });

  // Alo 1.226 + 1.227: gespeicherte A11y-Präferenzen beim Boot anwenden.
  useEffect(() => {
    const prefs = normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS));
    applyA11yPrefsToDocument(prefs, document);
    applyEffects(prefs.effects);
    return watchScrollPace(
      () => normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS)).effects,
    );
  }, []);

  const [installable, setInstallable] = useState(false);
  const [standalone, setStandalone] = useState(false);
  // The signed-in area stays mounted between its pages, so the dock can move and a call or an
  // open message is not cut off by a page change. Its own boundary resets each page.
  const routeKey = inAccountArea ? "alo-swipe-screens" : pathname;
  const [fullscreenRequested, setFullscreenRequested] = useState(false);
  const [accountRefreshFailed, setAccountRefreshFailed] = useState(false);

  useEffect(watchViewport, []);
  useEffect(watchTextFields, []);
  useEffect(watchOpenChoices, []);
  useEffect(installTouch, []);
  useEffect(() => {
    document.documentElement.dataset.aloArea = aloArea(pathname);
  }, [pathname]);

  useEffect(() => {
    clearProviderStorage();
    installGlobalErrorReporting();
    const syncMenuAccent = () => applyMenuAccent(getStoredMenuAccent(), getStoredTheme(), false);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "np-theme" && event.newValue && isThemeId(event.newValue))
        applyTheme(event.newValue);
      if (event.key === MENU_ACCENT_STORAGE_KEY) syncMenuAccent();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("np-theme-change", syncMenuAccent);
    window.addEventListener("alo-menu-accent-change", syncMenuAccent);
    syncMenuAccent();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("np-theme-change", syncMenuAccent);
      window.removeEventListener("alo-menu-accent-change", syncMenuAccent);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystemAppearance = () => {
      if (getStoredThemeMode() === "system") applyTheme(getStoredTheme());
    };
    media.addEventListener("change", syncSystemAppearance);
    return () => media.removeEventListener("change", syncSystemAppearance);
  }, []);

  useEffect(() => {
    const registerWorker = () => {
      void navigator.serviceWorker
        .register("/sw.js")
        .catch((err) => console.error("SW reg fail:", err));
    };
    if ("serviceWorker" in navigator) {
      if (document.readyState === "complete") registerWorker();
      else window.addEventListener("load", registerWorker, { once: true });
    }

    applyDesignStyle(getStoredDesignStyle());
    applyNavigationLayout(getStoredNavigationLayout());
    applyTheme(getStoredTheme());
    let active = true;
    (async () => {
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user.id;
        if (!uid || !active) return;
        const epoch = getAloOwnerEpoch();
        const knownOwner = getAloOwner();
        const { data } = await supabase
          .from("profiles")
          .select("theme")
          .eq("id", uid)
          .maybeSingle();
        const { data: currentSessionData } = await supabase.auth.getSession();
        if (
          !active ||
          currentSessionData.session?.user.id !== uid ||
          (getAloOwner() !== null && getAloOwner() !== uid) ||
          (knownOwner !== null && getAloOwnerEpoch() !== epoch)
        )
          return;
        applyAccountTheme(uid, data?.theme);
      } catch {
        // Theme loading is optional
      }
    })();
    return () => {
      active = false;
      window.removeEventListener("load", registerWorker);
    };
  }, []);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setStandalone(isStandalone);

    const handleDisplayMode = () =>
      setStandalone(
        window.matchMedia("(display-mode: standalone)").matches ||
          (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
      );
    window.matchMedia("(display-mode: standalone)").addEventListener("change", handleDisplayMode);

    const onBeforeInstallPrompt = () => {
      try {
        if (sessionStorage.getItem("alo-install-hint-dismissed") === "1") return;
      } catch {
        // ok
      }
      setInstallable(true);
    };
    const onAppInstalled = () => {
      setInstallable(false);
      setStandalone(true);
    };

    const tryAutoFullscreen = async () => {
      if (fullscreenRequested || document.fullscreenElement) return;
      const inStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      const inFullscreenMode = window.matchMedia("(display-mode: fullscreen)").matches;
      if (!inStandalone && !inFullscreenMode) return;
      setFullscreenRequested(true);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // blocked without gesture
      }
    };

    const onFirstInteraction = () => {
      void tryAutoFullscreen();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        window.setTimeout(() => {
          void tryAutoFullscreen();
        }, 200);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("pointerdown", onFirstInteraction, { passive: true });
    window.addEventListener("touchstart", onFirstInteraction, { passive: true });
    window.addEventListener("keydown", onFirstInteraction, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.setTimeout(() => {
      void tryAutoFullscreen();
    }, 400);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      window
        .matchMedia("(display-mode: standalone)")
        .removeEventListener("change", handleDisplayMode);
      window.removeEventListener("pointerdown", onFirstInteraction);
      window.removeEventListener("touchstart", onFirstInteraction);
      window.removeEventListener("keydown", onFirstInteraction);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fullscreenRequested]);

  useEffect(() => {
    let unsub: { unsubscribe: () => void } | undefined;
    let active = true;
    let currentUserId: string | null = getAloOwner();
    const reportRefreshFailure = (failure: unknown) => {
      if (!active) return;
      setAccountRefreshFailed(true);
      reportLovableError(failure, { boundary: "account_refresh" });
    };
    void runReportedTask(async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      if (!active) return;
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        const nextUserId = session?.user.id ?? null;
        const accountChanged = currentUserId !== nextUserId;
        // Update the owner before invalidating routes or permitting any
        // pending private work to write under its previous identity.
        observeAloAuthSession(event, nextUserId);
        if ((currentUserId && accountChanged) || event === "SIGNED_OUT") {
          clearSensitiveClientStorage();
          clearProviderMemory();
        }
        currentUserId = nextUserId;
        if (
          !accountChanged &&
          event !== "SIGNED_IN" &&
          event !== "SIGNED_OUT" &&
          event !== "USER_UPDATED"
        )
          return;
        void runReportedTask(() => router.invalidate(), reportRefreshFailure);
        if (event !== "SIGNED_OUT")
          void runReportedTask(() => queryClient.invalidateQueries(), reportRefreshFailure);
      });
      unsub = data.subscription;
    }, reportRefreshFailure);
    return () => {
      active = false;
      unsub?.unsubscribe();
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <div
        key={routeKey}
        id="alo-hauptinhalt"
        className={routeKey === "alo-swipe-screens" ? "alo-swipe-route" : "route-enter"}
      >
        <Outlet />
      </div>
      <GlobalAlarmMonitor />
      {(pathname === "/" || pathname === "/ai") && <NewYearEvent />}
      <MiraPointerOverlay />
      {installable && !standalone && (
        <aside
          aria-label="App installieren"
          className="mx-auto mb-24 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card/60 px-3 py-2"
        >
          <div className="flex items-start justify-between gap-2">
            <details className="min-w-0 flex-1 text-xs text-muted-foreground">
              <summary className="flex min-h-11 cursor-pointer items-center font-medium text-foreground">
                Alo als App installieren
              </summary>
              <p className="pb-2 leading-relaxed">
                Im Browser-Menü „App installieren“ oder „Zum Startbildschirm“ wählen.
              </p>
            </details>
            <button
              type="button"
              onClick={() => {
                setInstallable(false);
                try {
                  sessionStorage.setItem("alo-install-hint-dismissed", "1");
                } catch {
                  // ok
                }
              }}
              aria-label="Installationshinweis schließen"
              className="min-h-11 shrink-0 rounded-full px-2 text-[11px] text-muted-foreground transition hover:text-foreground"
            >
              Schließen
            </button>
          </div>
        </aside>
      )}
      <OfflineBanner />
      {accountRefreshFailed && (
        <aside
          role="alert"
          className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-sm rounded-xl border border-border bg-background p-3 text-sm text-foreground shadow-lg"
        >
          Kontosynchronisierung unterbrochen. Bitte lade Alo neu, bevor du weiterarbeitest. Nicht
          gespeicherte Eingaben können dabei verloren gehen.
          <button
            type="button"
            className="mt-2 block min-h-11 font-semibold underline"
            onClick={() => window.location.reload()}
          >
            Alo neu laden
          </button>
        </aside>
      )}
      <Toaster
        position="top-center"
        richColors
        visibleToasts={2}
        closeButton
        // Below the controls of every page header, above the dock and the input fields.
        mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 80px)", left: 12, right: 12 }}
      />
    </QueryClientProvider>
  );
}
