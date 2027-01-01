import { MiraMark } from "@/components/mira/MiraMark";
/**
 * Alo-Browser – ursprünglich aus Monicas Entwurf (Notion, 15.11.2026).
 * Sicherheit: Webseiten laufen in einem sandboxed iframe ohne allow-same-origin;
 * externe KI-/Proxy-Endpunkte sind frei zugängliche Dienste ohne Schlüssel.
 * Design: kompakte, tiefschwarze Browser-Oberfläche mit eigenem Kontrastsystem.
 * Tempo: Proxy- und Reader-Quellen werden parallel geraced (siehe lib/browser-fetch),
 * Seiten werden kurz gecacht. Fällt alles aus, bleibt die Seite über „Im neuen Tab öffnen“
 * erreichbar.
 *
 * Hier liegt das Laden und Navigieren. Adressfeld, Startseite, Tab-Übersicht, Bibliothek,
 * Leseansicht und Mira-Spalte sind eigene Dateien daneben.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import "./alo-browser.css";
import {
  browserProxyUrls,
  browserReaderUrl,
  cacheBrowserPage,
  fetchFirstUsable,
  looksLikeJsShell,
  readCachedBrowserPage,
} from "@/lib/browser-fetch";
import {
  browserLinkPolicy,
  containsPrivateBrowserAddress,
  looksLikeBrowserAddress,
  normalizeBrowserAddress,
} from "@/lib/browser-link-privacy";
import { browserAnswer, browserPageExtract } from "@/lib/browser-answer";
import { publishBrowserBar } from "@/lib/browser-bar";
import {
  browserAddressLabel,
  browserExcerpt,
  browserHost,
  browserPageTitle,
  browserReaderTitle,
  browserSearchEngine,
  type BrowserSuggestion,
} from "@/lib/browser-omnibox";
import { loadBrowserPageInParallel } from "@/lib/browser-page-loading";
import {
  createBrowserNavigationGuard,
  nextBrowserHistory,
  type BrowserHistoryEntry,
} from "@/platform/navigation/browser-navigation-guard";
import { isCurrentBrowserFrameMessage } from "@/lib/browser-frame-messages";
import {
  addBookmark,
  addToReadingList,
  createBrowserVisitCommit,
  emptyBrowserExtras,
  MAX_BROWSER_TABS,
  normalizeBrowserExtras,
  recordBrowserVisit,
  removeBookmark,
  saveBrowserTabs,
  type BrowserExtrasStore,
  type BrowserPlace,
} from "@/lib/browser-extras";
import { readLocal, writeLocal } from "@/lib/local-store";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { useGlide } from "@/hooks/useGlide";
import { BrowserLibrary, type LibrarySection } from "./BrowserLibrary";
import {
  BrowserMiraPanel,
  type BrowserMiraMessage,
  type MiraActivityEntry,
} from "./BrowserMiraPanel";
import { BrowserOmnibox } from "./BrowserOmnibox";
import { BrowserReader } from "./BrowserReader";
import { BrowserSiteMark } from "./BrowserSiteMark";
import { BrowserStart } from "./BrowserStart";
import { BrowserTabOverview } from "./BrowserTabOverview";
import { BrowserTabsIcon } from "./BrowserTabsIcon";
import { parseJinaSearchResults, takeBrowserOpenUrl } from "@/lib/mira-browser";
import { miraServePage, miraServePageText, runMiraSiteAction } from "@/lib/mira-browser-agent";
import { emitMiraPointer } from "@/lib/mira-computer-use";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Ellipsis,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  Layout,
  Plus,
  RotateCcw,
  RotateCw,
  Settings2,
  Share,
  Star,
  X,
} from "lucide-react";
import { prefersReducedMotion } from "@/lib/alo-motion";

type ViewMode = "home" | "search" | "web" | "reader" | "visual" | "private-link" | "failed";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}
/** Woher die Treffer kommen. „none“: Kein Suchdienst hat geantwortet. */
type SearchSource = "web" | "wikipedia" | "none";

interface Tab {
  id: string;
  title: string;
  url: string;
  /** Volle Adresse oder Suchbegriff, wie sie im Adressfeld stehen. */
  input: string;
  mode: ViewMode;
  htmlDoc: string;
  frameToken: string;
  readerText: string;
  excerpt: string;
  aiOverview: string;
  aiOverviewLoading: boolean;
  results: SearchResult[];
  searchSource: SearchSource;
  loading: boolean;
  /** Aus der letzten Sitzung und noch nicht wieder geladen. */
  asleep: boolean;
  history: BrowserHistoryEntry[];
  historyIndex: number;
  notice: string;
}

const EMPTY_PAGE = {
  htmlDoc: "",
  frameToken: "",
  readerText: "",
  excerpt: "",
  aiOverview: "",
  aiOverviewLoading: false,
  results: [] as SearchResult[],
  searchSource: "web" as SearchSource,
  asleep: false,
};

function emptyTab(id: string): Tab {
  return {
    ...EMPTY_PAGE,
    id,
    title: "Neuer Tab",
    url: "",
    input: "",
    mode: "home",
    loading: false,
    history: [],
    historyIndex: -1,
    notice: "",
  };
}

/** Das Ziel eines Tabs, oder `null` auf der Startseite. */
function tabPlace(tab: Tab): BrowserPlace | null {
  if (tab.mode === "home") return null;
  if (tab.mode === "search") return { kind: "search", value: tab.input, title: tab.input };
  return tab.url ? { kind: "url", value: tab.url, title: tab.title } : null;
}

function restoredTabs(extras: BrowserExtrasStore): Tab[] {
  const tabs = (extras.tabs ?? []).map((place, index): Tab => ({
    ...emptyTab(String(index + 1)),
    title: place.title,
    url: place.kind === "url" ? place.value : "",
    input: place.value,
    mode: place.kind === "url" ? "web" : "search",
    asleep: true,
    history: [{ kind: place.kind, value: place.value }],
    historyIndex: 0,
  }));
  return tabs.length ? tabs : [emptyTab("1")];
}

const VIEWS = [
  { mode: "web", label: "Web", Icon: Layout },
  { mode: "reader", label: "Text", Icon: BookOpen },
  { mode: "visual", label: "Bild", Icon: ImageIcon },
] as const;

function motionAllowed() {
  return !prefersReducedMotion();
}

/** So viele Seiten bleiben beim Tab-Wechsel geladen und behalten ihre Position. */
const LIVE_PAGES = 4;

const BROWSER_APP_LINKS = [
  { label: "Startseite", to: "/" },
  { label: "Mira", to: "/ai" },
  { label: "Nexus Chat", to: "/chat" },
  { label: "Training", to: "/training" },
  { label: "App-Bibliothek", to: "/areas" },
] as const;

function BrowserAppNavigation({ onNavigate }: { onNavigate: () => void }) {
  return (
    <nav aria-label="Alo-Bereiche" className="alo-browser-tools-links">
      {BROWSER_APP_LINKS.map((item) => (
        <Link key={item.to} to={item.to} onClick={onNavigate} className="alo-browser-tool-item">
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

// Bekannte Seiten für Sprachbefehle wie "Öffne YouTube", "Öffne Spiegel" usw.
const KNOWN_SITES: Record<string, string> = {
  wikipedia: "https://de.m.wikipedia.org/wiki/Wikipedia:Hauptseite",
  wiki: "https://de.m.wikipedia.org/wiki/Wikipedia:Hauptseite",
  tagesschau: "https://www.tagesschau.de",
  spiegel: "https://www.spiegel.de",
  zeit: "https://www.zeit.de",
  heise: "https://www.heise.de",
  github: "https://github.com",
  reddit: "https://www.reddit.com",
  hackernews: "https://news.ycombinator.com",
  youtube: "https://www.youtube.com",
  google: "https://google.com",
  alo: "https://alo-web.lovable.app",
};

export default function AloBrowser() {
  // Alo 1.218 + 1.219: lokal, nach Konto und Backend getrennt.
  const extrasOwner = useRef(getAloOwner()).current;
  const [browserExtras, setBrowserExtras] = useState<BrowserExtrasStore>(() =>
    normalizeBrowserExtras(readLocal("browser-extras", emptyBrowserExtras())),
  );
  const [tabs, setTabs] = useState<Tab[]>(() => restoredTabs(browserExtras));
  const [activeId, setActiveId] = useState<string>(
    () => tabs[browserExtras.tabs ? (browserExtras.activeTab ?? 0) : 0]?.id ?? "1",
  );
  const [recentIds, setRecentIds] = useState<string[]>([activeId]);
  const nextTabId = useRef(tabs.length);
  const [closedPlaces, setClosedPlaces] = useState<BrowserPlace[]>([]);
  const [panel, setPanel] = useState<"tabs" | LibrarySection | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState<boolean>(false);
  const [aiInput, setAiInput] = useState<string>("");
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const miraBrowserRequest = useRef<object | null>(null);
  const [miraActivity, setMiraActivity] = useState<MiraActivityEntry[]>([]);
  const [aiMessages, setAiMessages] = useState<BrowserMiraMessage[]>([
    {
      role: "ai",
      text: "Frag mich etwas zur Seite oder gib mir einen Befehl, zum Beispiel „Suche nach Krafttraining“, „Öffne tagesschau.de“ oder „Neuer Tab“.",
    },
  ]);

  const activeTab = tabs.find((t) => t.id === activeId) || tabs[0];
  const toolsRef = useRef<HTMLDetailsElement>(null);
  const toolsButtonRef = useRef<HTMLElement>(null);

  const closeTools = useCallback(() => {
    if (toolsRef.current) toolsRef.current.open = false;
  }, []);

  useEffect(() => {
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !toolsRef.current?.contains(event.target)) {
        closeTools();
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !toolsRef.current?.open) return;
      event.preventDefault();
      closeTools();
      toolsButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEscape);
    // A tap on the page itself lands in its frame and never reaches this document.
    window.addEventListener("blur", closeTools);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", closeTools);
    };
  }, [closeTools]);

  const [status, setStatus] = useState<{ text: string } | null>(null);
  const [extrasMessage, setExtrasMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 2600);
    return () => window.clearTimeout(timer);
  }, [status]);

  /** Liest immer den gespeicherten Stand, damit ein zweites Fenster nichts verliert. */
  const changeExtras = useCallback(
    (edit: (store: BrowserExtrasStore) => BrowserExtrasStore | string, quiet = false) => {
      const result = edit(
        normalizeBrowserExtras(readLocal("browser-extras", emptyBrowserExtras())),
      );
      const problem =
        typeof result === "string"
          ? result
          : getAloOwner() !== extrasOwner || !writeLocal("browser-extras", result)
            ? "Änderung konnte nicht gespeichert werden."
            : null;
      if (!quiet) setExtrasMessage(problem);
      if (problem || typeof result === "string") return false;
      setBrowserExtras(result);
      return true;
    },
    [extrasOwner],
  );

  const bookmark = browserExtras.bookmarks.find((item) => item.url === activeTab.url);
  const inReadingList = browserExtras.readingList.some((item) => item.url === activeTab.url);
  const saveActivePage = (kind: "bookmark" | "reading") => {
    const { url, title } = activeTab;
    if (!url) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let problem: string | null = null;
    const saved = changeExtras((store) => {
      const result =
        kind === "bookmark"
          ? addBookmark(store, url, title, id)
          : addToReadingList(store, url, title, id);
      if (typeof result === "string") problem = result;
      return result;
    }, true);
    setStatus({
      text: saved
        ? kind === "bookmark"
          ? "Als Favorit gespeichert."
          : "Zur Leseliste hinzugefügt."
        : (problem ?? "Änderung konnte nicht gespeichert werden."),
    });
  };
  const toggleBookmark = () => {
    if (!bookmark) return saveActivePage("bookmark");
    if (changeExtras((store) => removeBookmark(store, bookmark.id), true))
      setStatus({ text: "Favorit entfernt." });
  };
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const navigationGuard = useRef(createBrowserNavigationGuard()).current;
  const browserMount = useRef({ active: true });
  useEffect(() => {
    const mount = browserMount.current;
    mount.active = true;
    return () => {
      mount.active = false;
      browserMount.current = { active: false };
    };
  }, []);
  const beginBrowserNavigation = (tabId: string) => {
    const requestEpoch = getAloOwnerEpoch();
    const mount = browserMount.current;
    const currentNavigation = navigationGuard.begin(tabId);
    return {
      requestEpoch,
      isCurrent: () => mount.active && getAloOwnerEpoch() === requestEpoch && currentNavigation(),
    };
  };
  const browserFrameRef = useRef<HTMLIFrameElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);

  const updateTab = (id: string, patch: Partial<Tab>, isCurrent?: () => boolean) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === id && (!isCurrent || isCurrent()) ? { ...t, ...patch } : t)),
    );
  };

  const activate = (id: string) => {
    setActiveId(id);
    setRecentIds((prev) => [id, ...prev.filter((other) => other !== id)].slice(0, LIVE_PAGES));
  };

  // Offene Tabs überleben das Verlassen des Browsers.
  const saveTabs = useRef<() => void>(() => {});
  const savedTabs = useRef<string | null>(null);
  saveTabs.current = () => {
    const places = tabs.map(tabPlace);
    const position = Math.max(
      0,
      tabs.findIndex((tab) => tab.id === activeId),
    );
    const key = JSON.stringify([places, position]);
    if (key === savedTabs.current) return;
    if (savedTabs.current !== null || !browserExtras.tabs)
      changeExtras((store) => saveBrowserTabs(store, places, position), true);
    savedTabs.current = key;
  };
  useEffect(() => {
    const timer = window.setTimeout(() => saveTabs.current(), 400);
    return () => window.clearTimeout(timer);
  }, [tabs, activeId]);
  useEffect(() => {
    const flush = () => saveTabs.current();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const logMiraActivity = (text: string) => {
    setMiraActivity((prev) =>
      [
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text, at: Date.now() },
        ...prev,
      ].slice(0, 12),
    );
  };

  const pointMiraPointerAt = (el: Element | null, label: string) => {
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    emitMiraPointer({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label,
      active: true,
    });
  };

  const pointMiraPointerAtAddressBar = (label: string) => {
    pointMiraPointerAt(addressInputRef.current, label);
  };

  const ready = useRef(false);
  useEffect(() => {
    const requestEpoch = getAloOwnerEpoch();
    let cancelled = false;
    // StrictMode runs setup/cleanup/setup. Consume the one-time handoff
    // only from the surviving effect, not the simulated first mount.
    queueMicrotask(() => {
      if (cancelled || requestEpoch !== getAloOwnerEpoch()) return;
      const pending = takeBrowserOpenUrl();
      ready.current = true;
      if (pending && tabs[0].mode !== "home")
        openInNewTab({ kind: "url", value: pending, title: pending });
      else if (pending) void openUrl("1", pending, true);
      else wakeTab(activeTabRef.current);
      // Alo 1.238: configured start page only when no handoff exists.
      const configuredStart = browserExtras.startUrl;
      if (!pending && configuredStart && tabs[0]?.url === "" && tabs[0]?.mode === "home") {
        void openUrl("1", configuredStart, false);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ready.current) wakeTab(activeTabRef.current);
    // A restored tab loads only once somebody looks at it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  const navigate = useRef<(url: string, newTab?: boolean) => void>(() => {});
  useEffect(() => {
    let lastPageTab = 0;
    const onMessage = (ev: MessageEvent) => {
      if (
        !isCurrentBrowserFrameMessage(
          ev.source,
          ev.origin,
          ev.data?.frameToken,
          browserFrameRef.current?.contentWindow,
          activeTabRef.current.frameToken,
        )
      ) {
        return;
      }
      if (ev.data?.type === "ALO_NAVIGATE" && typeof ev.data.url === "string") {
        if (ev.data.newTab !== true) navigate.current(ev.data.url);
        else if (Date.now() - lastPageTab > 600) {
          // The page itself could post this too, so it may not flood the tabs.
          lastPageTab = Date.now();
          navigate.current(ev.data.url, true);
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const isLikelyUrl = looksLikeBrowserAddress;
  const normalizeUrl = normalizeBrowserAddress;

  const buildSafeSrcDoc = (rawHtml: string, baseUrl: string, frameToken: string) => {
    const cleaned = rawHtml
      .replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, "")
      .replace(/<meta[^>]*http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, "");

    const injected = `
    <base href="${baseUrl}">
    <style>html,body{max-width:100vw!important;overflow-x:hidden!important}</style>
    <script>
      var aloFrameToken = ${JSON.stringify(frameToken)};
      function aloFollow(e) {
        var a = e.target && e.target.closest ? e.target.closest('a') : null;
        if (!a || !a.href || !/^https?:/i.test(a.href) || (e.type === 'auxclick' && e.button !== 1)) return;
        e.preventDefault();
        var hash = a.href.indexOf('#');
        if (hash >= 0 && a.href.slice(0, hash) === document.baseURI.split('#')[0]) {
          var name = a.href.slice(hash + 1);
          try { name = decodeURIComponent(name); } catch (_) {}
          var goal = document.getElementById(name) || document.getElementsByName(name)[0];
          if (goal) goal.scrollIntoView(); else if (!name || name === 'top') scrollTo(0, 0);
          return;
        }
        parent.postMessage({ type: 'ALO_NAVIGATE', url: a.href, frameToken: aloFrameToken,
          newTab: e.type === 'auxclick' || e.ctrlKey || e.metaKey || a.target === '_blank' }, '*');
      }
      document.addEventListener('click', aloFollow, true);
      document.addEventListener('auxclick', aloFollow, true);
    </script>
  `;
    if (/<head[^>]*>/i.test(cleaned)) {
      return cleaned.replace(/<head[^>]*>/i, (m) => `${m}${injected}`);
    }
    return `<!DOCTYPE html><html><head>${injected}</head><body>${cleaned}</body></html>`;
  };

  /** Suchmaschinen lassen sich nicht einbetten: Das eigene Suchfeld öffnen und das sagen. */
  const openSearchStart = (tabId: string, name: string) => {
    navigationGuard.invalidate(tabId);
    updateTab(tabId, {
      ...EMPTY_PAGE,
      mode: "home",
      title: "Neuer Tab",
      url: "",
      input: "",
      loading: false,
    });
    setEngine(name);
  };

  const openUrl = async (
    tabId: string,
    rawTarget: string,
    pushHistory = true,
    historyIndex?: number,
  ) => {
    setEngine(null);
    const policy = browserLinkPolicy(normalizeUrl(rawTarget));
    if (policy.kind !== "preview") {
      const { isCurrent } = beginBrowserNavigation(tabId);
      const directUrl = policy.kind === "direct" ? policy.url : "";
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id !== tabId || !isCurrent()
            ? tab
            : {
                ...tab,
                ...EMPTY_PAGE,
                title: "Link direkt öffnen",
                url: directUrl,
                input: directUrl,
                mode: "private-link",
                loading: false,
                notice: directUrl
                  ? "Dieser Link kann private Informationen enthalten. Alo sendet ihn nicht an Vorschau- oder Mira-Dienste."
                  : "Diese Adresse ist ungültig oder enthält Zugangsdaten.",
                ...(directUrl
                  ? nextBrowserHistory(
                      tab.history,
                      tab.historyIndex,
                      { kind: "url", value: directUrl },
                      pushHistory,
                      historyIndex,
                    )
                  : {}),
              },
        ),
      );
      return;
    }
    const targetUrl = policy.url;

    const searchEngine = browserSearchEngine(targetUrl);
    if (searchEngine) {
      openSearchStart(tabId, searchEngine);
      return;
    }

    try {
      const u = new URL(targetUrl);
      if (u.hostname.includes("google.") && u.searchParams.get("q")) {
        runSearch(tabId, u.searchParams.get("q") || "", pushHistory, historyIndex);
        return;
      }
    } catch (_) {
      /* normale URL-Behandlung */
    }
    const { requestEpoch, isCurrent } = beginBrowserNavigation(tabId);

    let title = browserHost(targetUrl);
    const commitVisit = createBrowserVisitCommit(targetUrl, title, pushHistory, isCurrent);
    const visited = () => {
      if (!isCurrent()) return;
      changeExtras((store) => {
        const next = commitVisit(store, title);
        return next === store ? "" : next;
      }, true);
    };

    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        return {
          ...tab,
          ...EMPTY_PAGE,
          url: targetUrl,
          input: targetUrl,
          title,
          loading: true,
          mode: "web",
          notice: "",
          ...nextBrowserHistory(
            tab.history,
            tab.historyIndex,
            { kind: "url", value: targetUrl },
            pushHistory,
            historyIndex,
          ),
        };
      }),
    );

    const ytMatch = targetUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
      const ytDoc = `<!DOCTYPE html><html style="height:100%;margin:0;background:#000"><body style="height:100%;margin:0"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1" title="Eingebettetes YouTube-Video" style="width:100%;height:100%;border:0" allow="autoplay; fullscreen"></iframe></body></html>`;
      updateTab(tabId, {
        htmlDoc: ytDoc,
        frameToken: "",
        readerText: `YouTube Video: ${targetUrl}`,
        loading: false,
        mode: "web",
        notice: "",
      });
      visited();
      return;
    }

    const cachedPage = readCachedBrowserPage(targetUrl, requestEpoch);
    let hasUsableHtml = Boolean(cachedPage?.html && !looksLikeJsShell(cachedPage.html));
    let pageShown = false;
    const pagePromise = loadBrowserPageInParallel(
      async () => {
        if (cachedPage) return cachedPage.html;
        try {
          return await fetchFirstUsable(browserProxyUrls(targetUrl), { minLength: 200 });
        } catch {
          return "";
        }
      },
      async () => {
        if (cachedPage) return cachedPage.reader;
        try {
          return await fetchFirstUsable([browserReaderUrl(targetUrl)], {
            minLength: 40,
            headers: { Accept: "text/plain" },
          });
        } catch {
          return "";
        }
      },
      (html) => {
        if (isCurrent() && !looksLikeJsShell(html)) {
          const frameToken = crypto.randomUUID();
          const htmlDoc = buildSafeSrcDoc(html, targetUrl, frameToken);
          hasUsableHtml = true;
          pageShown = true;
          title = browserPageTitle(html) || title;
          // Record a page as soon as its genuine safe preview can be shown, not
          // when unrelated reader/answer work eventually settles.
          visited();
          updateTab(tabId, { htmlDoc, frameToken, mode: "web" }, isCurrent);
          updateTab(tabId, { title, excerpt: browserExcerpt(html, "") }, isCurrent);
        }
      },
      (reader) => {
        if (!isCurrent()) return;
        if (!hasUsableHtml) {
          title = browserReaderTitle(reader) || title;
          visited();
        }
        updateTab(tabId, { title, excerpt: browserExcerpt("", reader) }, isCurrent);
        updateTab(
          tabId,
          hasUsableHtml ? { readerText: reader } : { readerText: reader, mode: "reader" },
          isCurrent,
        );
      },
    ).then((page) => {
      if (isCurrent() && (page.html || page.reader)) {
        cacheBrowserPage(targetUrl, page.html, page.reader, requestEpoch);
      }
      return page;
    });
    const [page, servedPage] = await Promise.all([pagePromise, miraServePage(targetUrl)]);
    if (!isCurrent()) return;
    const { html: rawHtml, reader: readerTxt } = page;
    const shell = rawHtml ? looksLikeJsShell(rawHtml) : false;
    const frameBlocked = Boolean(servedPage?.frameBlocked);
    const reader = readerTxt || servedPage?.text || "";

    if ((rawHtml && !shell && pageShown) || reader) visited();

    if (rawHtml && !shell && !frameBlocked && pageShown) {
      // The page is already on screen: setting it again would load it a second time.
      updateTab(tabId, { readerText: reader, notice: "", loading: false }, isCurrent);
    } else if (reader) {
      updateTab(
        tabId,
        {
          htmlDoc: "",
          frameToken: "",
          readerText: reader,
          mode: "reader",
          loading: false,
          notice: frameBlocked
            ? "Diese Seite blockiert das Einbetten — ich habe sie als Text gelesen."
            : shell
              ? "Diese Seite baut ihren Inhalt erst per JavaScript auf — ich habe sie als Text gelesen."
              : "",
        },
        isCurrent,
      );
    } else {
      updateTab(
        tabId,
        {
          htmlDoc: "",
          frameToken: "",
          readerText: "",
          mode: "visual",
          loading: false,
          notice: frameBlocked
            ? "Diese Seite blockiert das Einbetten."
            : shell
              ? "Diese Seite baut ihren Inhalt erst per JavaScript auf."
              : "Keiner der Vorschau-Dienste hat geantwortet.",
        },
        isCurrent,
      );
    }
  };

  const runSearch = async (
    tabId: string,
    query: string,
    pushHistory = true,
    historyIndex?: number,
  ) => {
    const q = query.trim();
    if (!q) return;
    setEngine(null);
    if (containsPrivateBrowserAddress(q)) {
      const { isCurrent } = beginBrowserNavigation(tabId);
      updateTab(
        tabId,
        {
          ...EMPTY_PAGE,
          title: "Link direkt öffnen",
          url: "",
          mode: "private-link",
          loading: false,
          notice:
            "Die Suche enthält möglicherweise einen privaten Link. Öffne ihn direkt statt über die Websuche.",
        },
        isCurrent,
      );
      return;
    }
    const { requestEpoch, isCurrent } = beginBrowserNavigation(tabId);

    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        return {
          ...tab,
          ...EMPTY_PAGE,
          title: `${q} – Suche`,
          input: q,
          url: "",
          mode: "search",
          loading: true,
          aiOverviewLoading: true,
          notice: "",
          ...nextBrowserHistory(
            tab.history,
            tab.historyIndex,
            { kind: "search", value: q },
            pushHistory,
            historyIndex,
          ),
        };
      }),
    );

    if (pushHistory)
      changeExtras(
        (store) => recordBrowserVisit(store, { kind: "search", value: q, title: q }),
        true,
      );

    const fetchResults = async (): Promise<{ results: SearchResult[]; source: SearchSource }> => {
      try {
        const res = await fetchFirstUsable([`https://s.jina.ai/${encodeURIComponent(q)}`], {
          minLength: 40,
          headers: { Accept: "text/plain" },
        });
        const parsed = parseJinaSearchResults(res);
        if (parsed.length > 0) return { results: parsed, source: "web" };
      } catch (_) {
        /* Fallback unten */
      }

      try {
        const wikiRes = await fetch(
          `https://de.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=6&format=json&origin=*`,
        );
        const w = await wikiRes.json();
        return {
          source: "wikipedia",
          results: (w[1] || []).map((title: string, i: number) => ({
            title,
            snippet: w[2]?.[i] || "",
            url: w[3]?.[i] || `https://de.m.wikipedia.org/wiki/${encodeURIComponent(title)}`,
          })),
        };
      } catch (_) {
        return { results: [], source: "none" };
      }
    };

    // Zurück zu einer Suche zeigt sie sofort wieder, statt neu zu fragen.
    const cacheKey = `alo-search:${q}`;
    const known = readCachedBrowserPage(cacheKey, requestEpoch);
    const [found, overview] = await Promise.all([
      (known ? Promise.resolve(JSON.parse(known.html)) : fetchResults()).then(
        (answer: { results: SearchResult[]; source: SearchSource }) => {
          updateTab(
            tabId,
            {
              results: answer.results,
              searchSource: answer.source,
              excerpt: answer.results.map((result) => result.title).join(" · "),
              loading: false,
            },
            isCurrent,
          );
          return answer;
        },
      ),
      (known
        ? Promise.resolve(known.reader)
        : browserAnswer("Antworte kompakt in maximal 3 klaren Sätzen auf Deutsch.", q)
      ).then((text) => {
        updateTab(tabId, { aiOverview: text ?? "", aiOverviewLoading: false }, isCurrent);
        return text ?? "";
      }),
    ]);
    if (!isCurrent()) return;
    if (found.results.length)
      cacheBrowserPage(cacheKey, JSON.stringify(found), overview, requestEpoch);
    updateTab(
      tabId,
      {
        readerText:
          `Suche: ${q}\n\n${overview}\n\n` +
          found.results.map((f) => `${f.title}: ${f.snippet}`).join("\n"),
      },
      isCurrent,
    );
  };

  const run = (tabId: string, place: BrowserPlace) => {
    if (place.kind === "search") void runSearch(tabId, place.value);
    else void openUrl(tabId, place.value, true);
  };

  const addTab = () => {
    if (tabs.length >= MAX_BROWSER_TABS) {
      setStatus({ text: `Höchstens ${MAX_BROWSER_TABS} Tabs. Schließe zuerst einen.` });
      return null;
    }
    const id = String((nextTabId.current += 1));
    const position = tabs.findIndex((tab) => tab.id === activeTab.id) + 1;
    setTabs((prev) => [...prev.slice(0, position), emptyTab(id), ...prev.slice(position)]);
    return id;
  };
  const openNewTab = () => {
    const id = addTab();
    if (!id) return;
    activate(id);
    setPanel(null);
    setEngine(null);
    // On a phone the keyboard would cover the favourites, so it waits for a tap.
    if (window.matchMedia("(pointer: fine)").matches)
      requestAnimationFrame(() => addressInputRef.current?.focus());
  };
  const openInNewTab = (place: BrowserPlace, background = false) => {
    const id = addTab();
    if (!id) return;
    if (background) setStatus({ text: "Im Hintergrund geöffnet." });
    else activate(id);
    run(id, place);
  };
  /** Öffnet ein Ziel im aktuellen Tab und schließt, was darüber liegt. */
  const openPlace = (place: BrowserPlace, newTab = false) => {
    setPanel(null);
    if (newTab) openInNewTab(place);
    else run(activeTab.id, place);
  };
  navigate.current = (url, newTab) =>
    newTab
      ? openInNewTab({ kind: "url", value: url, title: url })
      : openPlace({ kind: "url", value: url, title: url });

  const wakeTab = (tab: Tab) => {
    if (!tab.asleep) return;
    const entry = tab.history[tab.historyIndex];
    if (entry.kind === "search") void runSearch(tab.id, entry.value, false);
    else void openUrl(tab.id, entry.value, false);
  };

  const reopenTab = () => {
    const [place, ...rest] = closedPlaces;
    if (!place) return;
    setClosedPlaces(rest);
    setPanel(null);
    openInNewTab(place);
  };

  const closeTab = (id: string) => {
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index < 0) return;
    const place = tabPlace(tabs[index]);
    if (place) setClosedPlaces((prev) => [place, ...prev].slice(0, 10));
    navigationGuard.invalidate(id);
    if (tabs.length === 1) {
      updateTab(id, emptyTab(id));
      setPanel(null);
      return;
    }
    const rest = tabs.filter((tab) => tab.id !== id);
    setTabs(rest);
    if (activeId === id) activate((rest[index] ?? rest[index - 1]).id);
  };

  const closeAllTabs = () => {
    const places = tabs.map(tabPlace).filter((place) => place !== null);
    for (const tab of tabs) navigationGuard.invalidate(tab.id);
    setClosedPlaces((prev) => [...places, ...prev].slice(0, 10));
    const id = String((nextTabId.current += 1));
    setTabs([emptyTab(id)]);
    activate(id);
    setPanel(null);
  };

  // Führt direkte Browser-Befehle an Mira aus ("Öffne tagesschau.de", "Suche nach X" ...)
  const tryExecuteBrowserCommand = async (
    rawText: string,
    isPageCurrent: () => boolean,
  ): Promise<string | null> => {
    if (!isPageCurrent()) return null;
    const clean = rawText.trim();
    const act = (label: string, activity = label) => {
      pointMiraPointerAtAddressBar(label);
      logMiraActivity(activity);
      if (window.matchMedia("(max-width: 700px)").matches) setAiOpen(false);
    };

    if (
      /^(?:öffne\s+|mach\s+)?(?:einen\s+)?neuen?r?\s+tab(?:\s+(?:öffnen|auf))?[.!]*$/i.test(clean)
    ) {
      act("Neuer Tab");
      openNewTab();
      return "Ich habe einen neuen Tab geöffnet.";
    }
    const shelf = clean.match(
      /^(?:öffne|zeig(?:e)?)\s+(?:mir\s+)?(?:den\s+|die\s+|meine\s+|meinen\s+)?(verlauf|favoriten|lesezeichen|leseliste)[.!]*$/i,
    )?.[1];
    if (shelf) {
      const section = /verlauf/i.test(shelf)
        ? "visits"
        : /liste/i.test(shelf)
          ? "reading"
          : "bookmarks";
      act(`Öffne ${shelf}`);
      setPanel(section);
      return "Ich habe die Bibliothek geöffnet.";
    }

    // Browser-Use: Mira bedient fremde Seiten (Links klicken, site-interne Suche)
    const operatesSite =
      Boolean(activeTab.url) &&
      (/^(?:klicke?|durchsuche)\b/i.test(clean) ||
        /^suche\s+(?:auf|im)\s+(?:dieser\s+|der\s+|dem\s+)?(?:seite|website|shop|angebot)\b/i.test(
          clean,
        ) ||
        /^öffne\s+.+\s+auf\s+(?:dieser\s+)?(?:seite|website)\b/i.test(clean));
    if (operatesSite && activeTab.url) {
      const siteAction = await runMiraSiteAction(clean, activeTab.url);
      if (!isPageCurrent()) return null;
      if (siteAction.kind === "navigated" || siteAction.kind === "search") {
        act(siteAction.label, `${siteAction.label} · ${activeTab.title}`);
        void openUrl(activeTab.id, siteAction.url, true);
        return siteAction.kind === "search"
          ? `${siteAction.label} …`
          : `Ich habe „${siteAction.label}“ geöffnet.`;
      }
      return siteAction.kind === "failed" ? siteAction.detail : "Das ging nicht.";
    }

    // "Suche nach ..." / "Google nach ..."
    const searchMatch = clean.match(
      /^(?:suche\s+nach|such\s+nach|suche|google\s+nach|finde\s+infos\s+über|recherchiere)\s+(.+)$/i,
    );
    if (searchMatch && searchMatch[1]) {
      const term = searchMatch[1].replace(/^["'„“]|["'„“]$/g, "").trim();
      act(`Suche: ${term}`, `Websuche: „${term}“`);
      void runSearch(activeTab.id, term);
      return `Ich suche im Web nach „${term}“.`;
    }

    // "Öffne <Website oder bekannter Name>"
    const openMatch = clean.match(/^(?:öffne|oeffne|geh\s+auf|gehe\s+auf|lade|open)\s+(.+)$/i);
    if (openMatch && openMatch[1]) {
      const target = openMatch[1].trim().replace(/[.!?]+$/, "");
      const address = KNOWN_SITES[target.toLowerCase().replace(/\s+/g, "")] ?? target;
      const name = browserSearchEngine(normalizeUrl(address));
      if (name) {
        act("Suchfeld öffnen");
        openSearchStart(activeTab.id, name);
        return `${name} lässt sich hier nicht einbetten. Ich habe dir Alos Suchfeld geöffnet.`;
      }
      if (isLikelyUrl(address)) {
        act(`Öffne ${target}`);
        void openUrl(activeTab.id, address, true);
        return `Ich öffne ${target}.`;
      }
      // Falls keine Domain angegeben ("Öffne Bayern München"), direkt danach suchen!
      act(`Suche: ${target}`, `Websuche: „${target}“`);
      void runSearch(activeTab.id, target);
      return `Ich habe nach „${target}“ gesucht.`;
    }

    return null;
  };

  const cancelMiraBrowserRequest = () => {
    if (!miraBrowserRequest.current) return;
    miraBrowserRequest.current = null;
    setAiLoading(false);
    setAiMessages((m) => [
      ...m,
      { role: "ai", text: "Anfrage gestoppt. Eine verspätete Antwort wird verworfen." },
    ]);
  };

  const askMira = async (promptText?: string) => {
    const q = (promptText ?? aiInput).trim();
    // A ref locks synchronously, including the first asynchronous command check.
    if (!q || miraBrowserRequest.current) return;
    if (activeTab.mode === "private-link") {
      setAiInput("");
      setAiOpen(true);
      setAiMessages((m) => [
        ...m,
        {
          role: "ai",
          text: "Für diesen Link bleiben externe Mira-Abfragen deaktiviert. Öffne die Originalseite oder wechsle zu einer öffentlichen Seite.",
        },
      ]);
      return;
    }
    const token = {};
    miraBrowserRequest.current = token;
    const requestEpoch = getAloOwnerEpoch();
    const mount = browserMount.current;
    const sameNavigation = navigationGuard.observe(activeTab.id);
    const isRequestCurrent = () =>
      miraBrowserRequest.current === token && mount.active && getAloOwnerEpoch() === requestEpoch;
    const isPageCurrent = () =>
      isRequestCurrent() && activeTabRef.current.id === activeTab.id && sameNavigation();
    const reply = (text: string) => {
      if (isRequestCurrent()) setAiMessages((m) => [...m, { role: "ai", text }]);
    };
    const stopIfPageChanged = () => {
      if (isPageCurrent()) return false;
      reply("Die Seite hat sich geändert. Die alte Anfrage wurde verworfen.");
      return true;
    };
    setAiInput("");
    setAiOpen(true);
    setAiLoading(true);
    setAiMessages((m) => [...m, { role: "user", text: q }]);

    try {
      // A command may intentionally initiate new navigation. It must still be
      // current before executing, but its success reply belongs to this request.
      const commandReply = await tryExecuteBrowserCommand(q, isPageCurrent);
      if (commandReply) {
        reply(commandReply);
        return;
      }
      if (stopIfPageChanged()) return;

      let servedText: string | null = null;
      if (!activeTab.readerText && activeTab.url) {
        servedText = await miraServePageText(activeTab.url);
      }
      // Never send a fetched page from a closed tab or previous account to Mira.
      if (stopIfPageChanged()) return;
      const context = activeTab.readerText
        ? activeTab.readerText.slice(0, 4500)
        : servedText
          ? servedText.slice(0, 4500)
          : `Aktueller Modus: ${activeTab.mode}, URL: ${activeTab.url || "Startseite"}`;
      if (activeTab.url) logMiraActivity(`Seiteninhalt gelesen: ${activeTab.title}`);

      const answer = await browserAnswer(
        "Du bist Mira, der hilfreiche KI-Browser-Agent in der App Alo. Antworte immer auf Deutsch, freundlich, direkt und gut lesbar.",
        `Seiteninhalt:\n${context}\n\nNutzer-Nachricht: ${q}`,
      );
      if (stopIfPageChanged()) return;
      const extract = answer ? "" : browserPageExtract(activeTab.readerText || servedText || "");
      reply(
        answer ??
          (extract
            ? `Mira antwortet gerade nicht. Hier sind Auszüge aus der Seite:\n\n${extract}`
            : "Mira antwortet gerade nicht. Versuche es gleich noch einmal."),
      );
    } catch {
      if (!stopIfPageChanged())
        reply("Mira konnte die Anfrage nicht abschließen. Versuche es erneut.");
    } finally {
      if (miraBrowserRequest.current === token) {
        miraBrowserRequest.current = null;
        if (mount.active && getAloOwnerEpoch() === requestEpoch) setAiLoading(false);
      }
    }
  };

  const submitAddress = (text: string) => {
    startRect.current =
      activeTab.mode === "home"
        ? (addressInputRef.current?.closest("form")?.getBoundingClientRect() ?? null)
        : null;
    setPanel(null);
    if (isLikelyUrl(text)) void openUrl(activeTab.id, text, true);
    else void runSearch(activeTab.id, text);
  };
  const pickSuggestion = (suggestion: BrowserSuggestion) => {
    if (suggestion.tabId && suggestion.tabId !== activeTab.id) {
      setPanel(null);
      activate(suggestion.tabId);
    } else openPlace(suggestion);
  };

  const goBack = () => {
    if (panel) {
      setPanel(null);
      return;
    }
    if (activeTab.historyIndex > 0) {
      const targetIndex = activeTab.historyIndex - 1;
      const target = activeTab.history[targetIndex];
      if (target.kind === "search") runSearch(activeTab.id, target.value, false, targetIndex);
      else openUrl(activeTab.id, target.value, false, targetIndex);
    } else {
      setEngine(null);
      navigationGuard.invalidate(activeTab.id);
      updateTab(activeTab.id, {
        mode: "home",
        url: "",
        input: "",
        title: "Neuer Tab",
        loading: false,
        frameToken: "",
        htmlDoc: "",
        historyIndex: -1,
        notice: "",
      });
    }
  };

  const goForward = () => {
    if (activeTab.historyIndex < activeTab.history.length - 1) {
      const targetIndex = activeTab.historyIndex + 1;
      const target = activeTab.history[targetIndex];
      if (target.kind === "search") runSearch(activeTab.id, target.value, false, targetIndex);
      else openUrl(activeTab.id, target.value, false, targetIndex);
    }
  };

  const reloadActiveTab = () => {
    if (activeTab.mode === "search") {
      const currentEntry = activeTab.history[activeTab.historyIndex];
      const query = currentEntry?.kind === "search" ? currentEntry.value : activeTab.input;
      runSearch(activeTab.id, query, false, activeTab.historyIndex);
      return;
    }
    if (activeTab.url) void openUrl(activeTab.id, activeTab.url, false);
  };

  const stopLoading = () => {
    navigationGuard.invalidate(activeTab.id);
    const somethingShown = activeTab.htmlDoc || activeTab.readerText || activeTab.results.length;
    updateTab(activeTab.id, {
      loading: false,
      aiOverviewLoading: false,
      ...(somethingShown ? {} : { mode: "failed", notice: "Du hast das Laden angehalten." }),
    });
  };

  const shareActivePage = async () => {
    const { url, title } = activeTab;
    try {
      if (navigator.share) await navigator.share({ url, title });
      else {
        await navigator.clipboard.writeText(url);
        setStatus({ text: "Link kopiert." });
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setStatus({ text: "Der Link konnte nicht geteilt werden." });
    }
  };

  const isHome = activeTab.mode === "home";
  const canGoBack = panel !== null || !isHome;
  const canGoForward = !panel && activeTab.historyIndex < activeTab.history.length - 1;
  useEffect(
    () => publishBrowserBar({ canGoBack, canGoForward, tabCount: tabs.length }),
    [canGoBack, canGoForward, tabs.length],
  );
  useEffect(() => () => publishBrowserBar(), []);

  // The search field of the start page travels up into the bar.
  const startRect = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const from = startRect.current;
    startRect.current = null;
    const bar = isHome ? null : addressInputRef.current?.closest("form");
    if (!from || !bar || !motionAllowed()) return;
    const to = bar.getBoundingClientRect();
    bar.animate(
      [
        {
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
        },
        { transform: "none" },
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [isHome]);

  // Panels give the focus back to whatever opened them.
  const panelOpener = useRef<HTMLElement | null>(null);
  const showPanel = (next: "tabs" | LibrarySection) => {
    if (!panel && document.activeElement instanceof HTMLElement)
      panelOpener.current = document.activeElement;
    setExtrasMessage(null);
    setPanel(next);
  };
  useEffect(() => {
    if (panel) return;
    const opener = panelOpener.current;
    panelOpener.current = null;
    if (opener?.isConnected && document.activeElement === document.body)
      opener.focus({ preventScroll: true });
  }, [panel]);
  useEffect(() => {
    if (!panel) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setPanel(null);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [panel]);

  const barActions = useRef<Record<string, () => void>>({});
  barActions.current = {
    "browser-back": goBack,
    "browser-forward": goForward,
    "browser-new-tab": openNewTab,
    "browser-tabs": () => (panel === "tabs" ? setPanel(null) : showPanel("tabs")),
    "browser-mira": () => {
      setPanel(null);
      setAiOpen((open) => !open || panel !== null);
    },
  };
  useEffect(() => {
    const onBottomTabAction = (event: Event) =>
      barActions.current[String((event as CustomEvent<unknown>).detail)]?.();
    window.addEventListener("alo-browser-tab", onBottomTabAction);
    return () => window.removeEventListener("alo-browser-tab", onBottomTabAction);
  }, []);

  const strip = useRef<HTMLDivElement>(null);
  useGlide(strip, tabs.map((tab) => tab.id).join(" "));
  useEffect(() => {
    strip.current
      ?.querySelector("[data-active=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeId, tabs.length]);

  const openPlaces = tabs.flatMap((tab) => {
    const place = tabPlace(tab);
    return place && tab.id !== activeId ? [{ ...place, id: tab.id }] : [];
  });
  const omnibox = {
    address: activeTab.input,
    extras: browserExtras,
    tabs: openPlaces,
    inputRef: addressInputRef,
    onSubmit: submitAddress,
    onPick: pickSuggestion,
  };
  const pageOpen = Boolean(activeTab.url) && activeTab.mode !== "private-link";
  const hasPage = pageOpen || activeTab.mode === "search";
  const waiting =
    activeTab.asleep ||
    (activeTab.loading &&
      !(
        (activeTab.mode === "web" && activeTab.htmlDoc) ||
        (activeTab.mode === "reader" && activeTab.readerText) ||
        activeTab.mode === "home"
      ));
  const menuItem = (
    label: string,
    icon: ReactNode,
    action: () => void,
    disabled = false,
  ): ReactNode => (
    <button
      type="button"
      className="alo-browser-tool-item"
      disabled={disabled}
      onClick={() => {
        closeTools();
        toolsButtonRef.current?.focus();
        action();
      }}
    >
      {icon} {label}
    </button>
  );

  return (
    <div className="alo-browser alo-browser-shell" data-home={isHome || undefined}>
      <header className="alo-browser-chrome">
        <div className="alo-browser-tabs">
          <div className="alo-browser-tab-strip" role="group" aria-label="Offene Tabs" ref={strip}>
            {tabs.map((tab) => {
              const place = tabPlace(tab);
              return (
                <div
                  key={tab.id}
                  className="alo-browser-tab"
                  data-glide={tab.id}
                  data-active={tab.id === activeId}
                  onAuxClick={(event) => {
                    if (event.button === 1) closeTab(tab.id);
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPanel(null);
                      activate(tab.id);
                    }}
                    className="alo-browser-tab-select"
                    aria-pressed={tab.id === activeId}
                    title={tab.title}
                  >
                    {place ? <BrowserSiteMark place={place} /> : <Globe aria-hidden="true" />}
                    <span>{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    className="alo-browser-icon alo-browser-tab-close"
                    aria-label={`Tab ${tab.title} schließen`}
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={openNewTab}
            className="alo-browser-icon"
            aria-label="Neuen Tab öffnen"
            title="Neuer Tab"
          >
            <Plus aria-hidden="true" />
          </button>
        </div>

        <div className="alo-browser-address-row">
          <div className="alo-browser-nav-controls" role="group" aria-label="Seitennavigation">
            <button
              type="button"
              onClick={goBack}
              disabled={!canGoBack}
              className="alo-browser-icon"
              aria-label="Zurück"
              title="Zurück"
            >
              <ArrowLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={!canGoForward}
              className="alo-browser-icon"
              aria-label="Vorwärts"
              title="Vorwärts"
            >
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
          {isHome ? (
            <span className="alo-browser-wordmark">
              <Globe aria-hidden="true" /> Alo Browser
            </span>
          ) : (
            <BrowserOmnibox
              {...omnibox}
              key={activeTab.id}
              variant="bar"
              label={activeTab.url ? browserHost(activeTab.url) : activeTab.input}
              leading={
                pageOpen && (
                  <button
                    type="button"
                    className="alo-browser-icon"
                    aria-label="Leseansicht"
                    title="Leseansicht"
                    aria-pressed={activeTab.mode === "reader"}
                    disabled={
                      !activeTab.readerText || (activeTab.mode === "reader" && !activeTab.htmlDoc)
                    }
                    onClick={() =>
                      updateTab(activeTab.id, {
                        mode: activeTab.mode === "reader" ? "web" : "reader",
                      })
                    }
                  >
                    <BookOpen aria-hidden="true" />
                  </button>
                )
              }
              trailing={
                <>
                  {pageOpen && (
                    <button
                      type="button"
                      onClick={toggleBookmark}
                      aria-label="Als Favorit speichern"
                      title={bookmark ? "Favorit entfernen" : "Als Favorit speichern"}
                      aria-pressed={Boolean(bookmark)}
                      className="alo-browser-icon alo-browser-star"
                    >
                      <Star aria-hidden="true" />
                    </button>
                  )}
                  {activeTab.loading ? (
                    <button
                      type="button"
                      onClick={stopLoading}
                      className="alo-browser-icon"
                      aria-label="Laden anhalten"
                      title="Laden anhalten"
                    >
                      <X aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={reloadActiveTab}
                      disabled={!hasPage}
                      className="alo-browser-icon"
                      aria-label="Neu laden"
                      title="Neu laden"
                    >
                      <RotateCw aria-hidden="true" />
                    </button>
                  )}
                </>
              }
            />
          )}
          <button
            type="button"
            onClick={() => (panel === "tabs" ? setPanel(null) : showPanel("tabs"))}
            aria-pressed={panel === "tabs"}
            aria-label={`Tab-Übersicht, ${tabs.length} offen`}
            className="alo-browser-icon alo-browser-wide-action"
            title="Tab-Übersicht"
          >
            <BrowserTabsIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setAiOpen(!aiOpen)}
            aria-pressed={aiOpen}
            aria-label="Mira im Browser"
            className="alo-browser-icon alo-browser-mira-toggle alo-browser-wide-action"
            title="Mira"
          >
            <MiraMark />
            <span>Mira</span>
          </button>
          <details className="alo-browser-tools" ref={toolsRef}>
            <summary
              ref={toolsButtonRef}
              className="alo-browser-icon"
              aria-label="Browser-Menü"
              title="Browser-Menü"
            >
              <Ellipsis aria-hidden="true" />
            </summary>
            <div className="alo-browser-tools-sheet">
              {pageOpen && (
                <>
                  <div className="alo-browser-segments" role="group" aria-label="Ansicht der Seite">
                    {VIEWS.map(({ mode, label, Icon }) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={activeTab.mode === mode}
                        disabled={
                          (mode === "web" && !activeTab.htmlDoc) ||
                          (mode === "reader" && !activeTab.readerText)
                        }
                        onClick={() => {
                          updateTab(activeTab.id, { mode });
                          closeTools();
                        }}
                      >
                        <Icon aria-hidden="true" /> {label}
                      </button>
                    ))}
                  </div>
                  {menuItem(
                    inReadingList ? "Steht auf der Leseliste" : "Zur Leseliste hinzufügen",
                    <BookMarked aria-hidden="true" />,
                    () => saveActivePage("reading"),
                    inReadingList,
                  )}
                  {menuItem(
                    "Link teilen",
                    <Share aria-hidden="true" />,
                    () => void shareActivePage(),
                  )}
                  <a
                    href={activeTab.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="alo-browser-tool-item"
                    onClick={closeTools}
                  >
                    <ExternalLink aria-hidden="true" /> Im neuen Tab öffnen
                    <small>Originalseite</small>
                  </a>
                  <hr />
                </>
              )}
              {menuItem("Neuer Tab", <Plus aria-hidden="true" />, openNewTab)}
              {menuItem(
                "Geschlossenen Tab öffnen",
                <RotateCcw aria-hidden="true" />,
                reopenTab,
                !closedPlaces.length,
              )}
              <hr />
              {menuItem("Favoriten", <Star aria-hidden="true" />, () => showPanel("bookmarks"))}
              {menuItem("Leseliste", <BookOpen aria-hidden="true" />, () => showPanel("reading"))}
              {menuItem("Verlauf", <History aria-hidden="true" />, () => showPanel("visits"))}
              {menuItem("Optionen", <Settings2 aria-hidden="true" />, () => showPanel("options"))}
              <p>Alo-Bereiche</p>
              <BrowserAppNavigation onNavigate={closeTools} />
            </div>
          </details>
        </div>
        <span className="alo-browser-loading" data-on={activeTab.loading || undefined} />
      </header>

      <div className="alo-browser-body">
        <main
          className="alo-browser-content"
          aria-label="Browser-Inhalt"
          aria-busy={activeTab.loading}
          inert={panel !== null}
        >
          {tabs
            .filter((tab) => tab.htmlDoc && (tab.id === activeId || recentIds.includes(tab.id)))
            .map((tab) => {
              const shown = tab.id === activeId && tab.mode === "web";
              return (
                <iframe
                  key={tab.id}
                  ref={tab.id === activeId ? browserFrameRef : null}
                  srcDoc={tab.htmlDoc}
                  title={tab.title}
                  className="alo-browser-frame"
                  data-shown={shown}
                  inert={!shown}
                  sandbox="allow-scripts allow-forms allow-popups"
                />
              );
            })}
          {waiting ? (
            <div className="alo-browser-state" role="status">
              <BrowserSiteMark
                place={
                  activeTab.url
                    ? { kind: "url", value: activeTab.url }
                    : { kind: "search", value: activeTab.input }
                }
              />
              <p>
                {activeTab.url
                  ? `${browserHost(activeTab.url)} wird geladen …`
                  : `Suche nach „${activeTab.input}“ …`}
              </p>
            </div>
          ) : activeTab.mode === "private-link" || activeTab.mode === "failed" ? (
            <div className="alo-browser-state">
              <h2>{activeTab.mode === "failed" ? "Seite nicht geladen" : "Link direkt öffnen"}</h2>
              <p role="status">{activeTab.notice}</p>
              {activeTab.url && (
                <a
                  href={activeTab.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alo-browser-primary"
                >
                  Originalseite öffnen <ExternalLink aria-hidden="true" />
                </a>
              )}
              {activeTab.mode === "failed" && (
                <button type="button" className="alo-browser-text-button" onClick={reloadActiveTab}>
                  Erneut versuchen
                </button>
              )}
            </div>
          ) : isHome ? (
            <BrowserStart
              key={activeTab.id}
              extras={browserExtras}
              engine={engine}
              onOpen={openPlace}
              onShow={showPanel}
              search={<BrowserOmnibox {...omnibox} variant="start" label="" />}
            />
          ) : activeTab.mode === "search" ? (
            <div className="alo-browser-results">
              <h1 className="sr-only">Suche nach {activeTab.input}</h1>
              {activeTab.aiOverview ? (
                <div className="alo-browser-answer">
                  <h2>
                    <MiraMark /> Kurz beantwortet
                  </h2>
                  <p>{activeTab.aiOverview}</p>
                  <small>Von einer KI geschrieben. Prüfe Wichtiges in den Treffern.</small>
                </div>
              ) : (
                activeTab.aiOverviewLoading && (
                  <p role="status" className="alo-browser-note">
                    Mira fasst zusammen …
                  </p>
                )
              )}
              {activeTab.searchSource === "wikipedia" && activeTab.results.length > 0 && (
                <p className="alo-browser-note">
                  Die Websuche hat nicht geantwortet. Diese Treffer kommen aus Wikipedia.
                </p>
              )}
              {activeTab.results.length > 0 ? (
                <ul>
                  {activeTab.results.map((r) => (
                    <li key={r.url}>
                      <button
                        type="button"
                        className="alo-browser-result"
                        onClick={(event) =>
                          event.ctrlKey || event.metaKey
                            ? openInNewTab({ kind: "url", value: r.url, title: r.title }, true)
                            : openUrl(activeTab.id, r.url, true)
                        }
                      >
                        <span>
                          <BrowserSiteMark place={{ kind: "url", value: r.url }} />
                          <small>{browserAddressLabel(r.url)}</small>
                        </span>
                        <strong>{r.title}</strong>
                        {r.snippet && <p>{r.snippet}</p>}
                      </button>
                      <button
                        type="button"
                        className="alo-browser-icon"
                        aria-label={`${r.title} im Hintergrund öffnen`}
                        title="Im Hintergrund öffnen"
                        onClick={() =>
                          openInNewTab({ kind: "url", value: r.url, title: r.title }, true)
                        }
                      >
                        <Plus aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="alo-browser-state">
                  <h2>
                    {activeTab.searchSource === "none"
                      ? "Die Suche antwortet gerade nicht"
                      : "Keine Treffer"}
                  </h2>
                  <p>
                    {activeTab.searchSource === "none"
                      ? "Prüfe deine Verbindung oder versuche es gleich noch einmal."
                      : activeTab.searchSource === "wikipedia"
                        ? "Die Websuche hat nicht geantwortet, und Wikipedia kennt dazu nichts."
                        : "Versuche andere Wörter oder suche direkt bei DuckDuckGo."}
                  </p>
                  <button type="button" className="alo-browser-primary" onClick={reloadActiveTab}>
                    Erneut suchen
                  </button>
                  <a
                    href={`https://duckduckgo.com/?q=${encodeURIComponent(activeTab.input)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="alo-browser-text-button"
                  >
                    Bei DuckDuckGo suchen <ExternalLink aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          ) : activeTab.mode === "visual" ? (
            <figure className="alo-browser-visual">
              <img
                src={`https://image.thum.io/get/width/1200/noanimate/${activeTab.url}`}
                alt={`Bild der Seite ${activeTab.title}`}
                loading="lazy"
                decoding="async"
                onError={() =>
                  updateTab(activeTab.id, {
                    mode: "failed",
                    notice: activeTab.notice || "Für diese Seite gibt es gerade kein Bild.",
                  })
                }
              />
              <figcaption>
                {activeTab.notice} Das ist nur ein Bild der Seite.{" "}
                <a href={activeTab.url} target="_blank" rel="noopener noreferrer">
                  Originalseite öffnen <ExternalLink aria-hidden="true" />
                </a>
              </figcaption>
            </figure>
          ) : activeTab.mode === "reader" ? (
            <BrowserReader
              key={activeTab.url}
              title={activeTab.title}
              url={activeTab.url}
              text={activeTab.readerText}
              notice={activeTab.notice}
              onNavigate={(url, newTab) => navigate.current(url, newTab)}
              onSummarize={() => askMira("Fasse diese Seite in 5 kurzen Stichpunkten zusammen.")}
            />
          ) : null}
        </main>

        {panel === "tabs" ? (
          <BrowserTabOverview
            tabs={tabs.map((tab) => ({
              id: tab.id,
              title: tab.title,
              excerpt: tab.excerpt,
              place: tabPlace(tab),
            }))}
            activeId={activeId}
            canReopen={closedPlaces.length > 0}
            onSelect={(id) => {
              activate(id);
              setPanel(null);
            }}
            onClose={closeTab}
            onNew={openNewTab}
            onReopen={reopenTab}
            onCloseAll={closeAllTabs}
            onDone={() => setPanel(null)}
          />
        ) : (
          panel && (
            <BrowserLibrary
              section={panel}
              onSection={setPanel}
              browserExtras={browserExtras}
              change={changeExtras}
              message={extrasMessage}
              onOpen={openPlace}
              onDone={() => setPanel(null)}
            />
          )
        )}

        {aiOpen && (
          <BrowserMiraPanel
            hasPage={hasPage}
            messages={aiMessages}
            miraActivity={miraActivity}
            input={aiInput}
            loading={aiLoading}
            onInput={setAiInput}
            onAsk={(prompt) => void askMira(prompt)}
            onCancel={cancelMiraBrowserRequest}
            onClose={() => setAiOpen(false)}
          />
        )}

        <p role="status" className="alo-browser-status" data-on={status !== null || undefined}>
          {status?.text}
        </p>
      </div>
    </div>
  );
}
