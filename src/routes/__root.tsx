import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { GlobalAlarmMonitor } from "@/components/AlarmMonitor";
import { MiraPointerOverlay } from "@/components/mira/MiraPointerOverlay";
import { setActiveMiraRouter } from "@/lib/mira-computer-use";
import { getUsableViewportHeight } from "@/lib/viewport-height";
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
import { applyTheme, getStoredTheme, getStoredThemeMode, isThemeId } from "@/lib/theme";
import {
  applyA11yPrefsToDocument,
  DEFAULT_A11Y_PREFS,
  normalizeA11yPrefs,
  normalizeUsageStore,
  trackAppOpen,
  trackedAppForPath,
} from "@/lib/alo-preferences";
import { readLocal, writeLocal } from "@/lib/local-store";
import { applyMenuAccent, getStoredMenuAccent, MENU_ACCENT_STORAGE_KEY } from "@/lib/menu-accent";
import { applyDesignStyle, getStoredDesignStyle } from "@/lib/design-style";
import { applyNavigationLayout, getStoredNavigationLayout } from "@/lib/navigation-layout";
import { swipeScreenFromPath } from "@/lib/module-navigation";
import { clearProviderStorage, clearSensitiveClientStorage } from "@/lib/sensitive-storage";
import { clearProviderMemory } from "@/lib/ai-provider-memory";
import { isDynamicImportFetchError } from "@/lib/module-load-error";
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
            ? "Möglicherweise ist eine ältere App-Version geöffnet oder die Verbindung wurde unterbrochen. Prüfe deine Verbindung und aktualisiere die App."
            : "Es ist ein Fehler aufgetreten. Lade die Seite neu oder gehe zurück zur Startseite."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (moduleLoadError) {
                window.location.reload();
                return;
              }
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {moduleLoadError ? "App aktualisieren" : "Erneut versuchen"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Zur Startseite
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Alo — All in one" },
      {
        name: "description",
        content: "Alo vereint Training, Mira für Alltag und Wissen sowie Nexus Chat.",
      },
      { name: "theme-color", content: "#0b0b0f" },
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

      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <head>
        <HeadContent />
      </head>
      <body>
        {/* Alo 1.239: Skip-Link für Tastaturnutzung, Ziel ist das Hauptinhalts-Element. */}
        <a href="#alo-hauptinhalt" className="alo-skip-link">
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
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // Alo 1.226 + 1.227: gespeicherte A11y-Präferenzen beim Boot anwenden.
  useEffect(() => {
    const prefs = normalizeA11yPrefs(readLocal("a11y-prefs", DEFAULT_A11Y_PREFS));
    applyA11yPrefsToDocument(prefs, document);
  }, []);

  // Alo 1.228: ehrliche Öffnungs-Zähler je tracked App (gerätelokal).
  useEffect(() => {
    const app = trackedAppForPath(pathname);
    if (!app) return;
    const current = normalizeUsageStore(readLocal("usage", { opens: {}, firstOpenedAt: {} }));
    writeLocal("usage", trackAppOpen(current, app));
  }, [pathname]);
  const [installable, setInstallable] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const routeKey = swipeScreenFromPath(pathname) ? "alo-swipe-screens" : pathname;
  const [fullscreenRequested, setFullscreenRequested] = useState(false);

  const updateViewportHeight = () => {
    const height = getUsableViewportHeight(window.visualViewport?.height, window.innerHeight);
    if (height !== null) {
      document.documentElement.style.setProperty("--app-viewport-height", `${height}px`);
    }
  };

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
    updateViewportHeight();
    window.addEventListener("resize", updateViewportHeight);
    window.addEventListener("pageshow", updateViewportHeight);
    window.addEventListener("orientationchange", updateViewportHeight);
    window.visualViewport?.addEventListener("resize", updateViewportHeight);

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
    (async () => {
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user.id;
        if (!uid) return;
        const { data } = await supabase
          .from("profiles")
          .select("theme")
          .eq("id", uid)
          .maybeSingle();
        const t = data?.theme;
        if (isThemeId(t)) applyTheme(t);
      } catch {
        // Theme loading is optional
      }
    })();
    return () => {
      window.removeEventListener("load", registerWorker);
      window.removeEventListener("resize", updateViewportHeight);
      window.removeEventListener("pageshow", updateViewportHeight);
      window.removeEventListener("orientationchange", updateViewportHeight);
      window.visualViewport?.removeEventListener("resize", updateViewportHeight);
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
      window.removeEventListener("resize", updateViewportHeight);
      window.removeEventListener("pageshow", updateViewportHeight);
      window.removeEventListener("orientationchange", updateViewportHeight);
      window.visualViewport?.removeEventListener("resize", updateViewportHeight);
      window.removeEventListener("pointerdown", onFirstInteraction);
      window.removeEventListener("touchstart", onFirstInteraction);
      window.removeEventListener("keydown", onFirstInteraction);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fullscreenRequested]);

  useEffect(() => {
    let unsub: { unsubscribe: () => void } | undefined;
    let currentUserId: string | null = null;
    (async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") {
          currentUserId = session?.user.id ?? null;
          return;
        }
        if (event === "SIGNED_IN") {
          const nextUserId = session?.user.id ?? null;
          if (currentUserId && nextUserId && currentUserId !== nextUserId) {
            clearSensitiveClientStorage();
            clearProviderMemory();
          }
          currentUserId = nextUserId;
        }
        if (event === "SIGNED_OUT") {
          clearSensitiveClientStorage();
          clearProviderMemory();
          currentUserId = null;
        }
        if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      });
      unsub = data.subscription;
    })();
    return () => unsub?.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <div
        key={routeKey}
        className={routeKey === "alo-swipe-screens" ? "alo-swipe-route" : "route-enter"}
      >
        <Outlet />
      </div>
      <GlobalAlarmMonitor />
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
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
