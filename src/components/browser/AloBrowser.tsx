/**
 * Alo-Browser – integriert aus Monicas Entwurf (Notion, 15.11.2026).
 * Bereinigt für das Alo-Repo: Notion-Markdown-Artefakte entfernt, TypeScript-Typen
 * angepasst (FormEvent/MouseEvent), SEARCH_DOMAINS-Regex korrigiert.
 * Sicherheit: Webseiten laufen in einem sandboxed iframe ohne allow-same-origin;
 * externe KI-/Proxy-Endpunkte sind frei zugängliche Dienste ohne Schlüssel.
 * Design: vollständig über die Alo-Theme-Tokens (Apple-HIG-fähig, Light/Dark).
 * Tempo: Proxy- und Reader-Quellen werden parallel geraced (siehe lib/browser-fetch),
 * Seiten werden kurz gecacht. Fällt alles aus, bleibt die Seite über Visuell +
 * „Im neuen Tab öffnen“ erreichbar.
 */
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import {
  browserProxyUrls,
  browserReaderUrl,
  cacheBrowserPage,
  fetchFirstUsable,
  looksLikeJsShell,
  readCachedBrowserPage,
} from "@/lib/browser-fetch";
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
  emptyBrowserExtras,
  normalizeBrowserExtras,
  removeBookmark,
  removeReadingItem,
  setBrowserStartUrl,
  type BrowserExtrasStore,
} from "@/lib/browser-extras";
import { AloEmptyState } from "@/components/alo/AloEmptyState";
import { readLocal, writeLocal } from "@/lib/local-store";
import { parseJinaSearchResults, takeBrowserOpenUrl } from "@/lib/mira-browser";
import { miraServePage, miraServePageText, runMiraSiteAction } from "@/lib/mira-browser-agent";
import { emitMiraPointer } from "@/lib/mira-computer-use";
import {
  Globe,
  Search,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Sparkles,
  BookOpen,
  Layout,
  Image as ImageIcon,
  ExternalLink,
  Plus,
  X,
  ShieldCheck,
  Loader2,
  Send,
  Activity,
  Bookmark,
  BookMarked,
  Trash2,
} from "lucide-react";

type ViewMode = "home" | "google" | "search" | "web" | "reader" | "visual";

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface MiraActivityEntry {
  id: string;
  text: string;
  at: number;
}

interface Tab {
  id: string;
  title: string;
  url: string;
  input: string;
  mode: ViewMode;
  htmlDoc: string;
  frameToken: string;
  readerText: string;
  aiOverview: string;
  results: SearchResult[];
  loading: boolean;
  history: BrowserHistoryEntry[];
  historyIndex: number;
  notice: string;
}

const QUICK_LINKS = [
  { num: "01", title: "Google Suche", desc: "Direkt im Alo-Browser suchen", special: "google" },
  {
    num: "02",
    title: "Wikipedia",
    desc: "Enzyklopädie & Wissen",
    url: "https://de.m.wikipedia.org/wiki/Wikipedia:Hauptseite",
  },
  {
    num: "03",
    title: "Tagesschau",
    desc: "Aktuelle Nachrichten",
    url: "https://www.tagesschau.de",
  },
  {
    num: "04",
    title: "Krafttraining",
    desc: "Wissen rund ums Training",
    url: "https://de.m.wikipedia.org/wiki/Krafttraining",
  },
];

const BROWSER_APP_LINKS = [
  { label: "Startseite", to: "/" },
  { label: "Mira", to: "/ai" },
  { label: "Nexus Chat", to: "/chat" },
  { label: "Training", to: "/training" },
  { label: "Weitere Bereiche", to: "/areas" },
] as const;

function BrowserAppNavigation({ layout }: { layout: "sidebar" | "mobile" }) {
  const isSidebar = layout === "sidebar";
  const linkClass =
    "flex min-h-11 shrink-0 items-center rounded-xl px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm";

  return (
    <nav aria-label="Alo-Bereiche" className={isSidebar ? "" : "w-max min-w-full"}>
      {isSidebar && (
        <p className="px-1 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Alo · Apps
        </p>
      )}
      <div className={isSidebar ? "mt-2 grid gap-1" : "flex items-center gap-1"}>
        <span aria-current="page" className={`${linkClass} bg-primary/15 text-primary`}>
          Browser
        </span>
        {BROWSER_APP_LINKS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`${linkClass} text-muted-foreground hover:bg-muted hover:text-foreground`}
          >
            {item.label}
          </Link>
        ))}
      </div>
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

const SEARCH_DOMAINS =
  /^(https?:\/\/)?(www\.)?(google\.(com|de|at|ch)|bing\.com|duckduckgo\.com|yahoo\.com)\/?$/i;

// Robuste KI-Abfrage mit mehreren Fallbacks (verhindert "Keine Antwort erhalten.")
async function fetchSmartAI(
  systemPrompt: string,
  userPrompt: string,
  fallbackContext = "",
): Promise<string> {
  // Versuch 1: Schneller GET-Text-Endpunkt von Pollinations (kein CORS-Preflight-Problem!)
  try {
    const combined = `${systemPrompt}\n\n${userPrompt}`.slice(0, 1800);
    const url = `https://text.pollinations.ai/${encodeURIComponent(combined)}?model=openai&seed=${Date.now() % 10000}`;
    const r1 = await fetch(url);
    if (r1.ok) {
      const txt = (await r1.text()).trim();
      if (txt && txt.length > 2 && !txt.startsWith("<!DOCTYPE")) {
        // Falls JSON zurückkommt, sauber auspacken
        if (txt.startsWith("{")) {
          try {
            const j = JSON.parse(txt);
            const extracted = j.choices?.[0]?.message?.content || j.content || j.response || "";
            if (extracted) return extracted.trim();
          } catch (_) {
            /* weiter zum nächsten Versuch */
          }
        }
        return txt;
      }
    }
  } catch (_) {
    /* weiter zum nächsten Versuch */
  }

  // Versuch 2: POST-Endpunkt mit flexiblem JSON/Text-Parser
  try {
    const r2 = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt.slice(0, 4000) },
        ],
      }),
    });
    if (r2.ok) {
      const raw = (await r2.text()).trim();
      if (raw.startsWith("{")) {
        try {
          const j = JSON.parse(raw);
          const content = j.choices?.[0]?.message?.content || j.message?.content || j.text || "";
          if (content) return content.trim();
        } catch (_) {
          /* weiter zum nächsten Versuch */
        }
      } else if (raw.length > 2) {
        return raw;
      }
    }
  } catch (_) {
    /* weiter zum nächsten Versuch */
  }

  // Versuch 3: Intelligenter lokaler Extraktor, damit NIEMALS eine leere Fehlermeldung erscheint
  if (fallbackContext && fallbackContext.length > 60) {
    const lines = fallbackContext
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 45 && !l.startsWith("http") && !l.startsWith("!["));
    if (lines.length > 0) {
      return (
        "📌 **Wichtigste Auszüge der geöffneten Seite:**\n\n" +
        lines
          .slice(0, 5)
          .map((l) => `• ${l.slice(0, 220)}`)
          .join("\n\n")
      );
    }
  }

  return "Ich bin bereit! Sag mir z. B. **„Öffne Wikipedia“**, **„Suche nach Push-Up Weltrekord“** oder öffne eine Webseite, damit ich sie dir zusammenfasse.";
}

export default function AloBrowser() {
  const [tabs, setTabs] = useState<Tab[]>([
    {
      id: "1",
      title: "Start",
      url: "",
      input: "",
      mode: "home",
      htmlDoc: "",
      frameToken: "",
      readerText: "",
      aiOverview: "",
      results: [],
      loading: false,
      history: [],
      historyIndex: -1,
      notice: "",
    },
  ]);
  const [activeId, setActiveId] = useState<string>("1");
  const [boxQuery, setBoxQuery] = useState<string>("");
  const [aiOpen, setAiOpen] = useState<boolean>(false);
  const [aiInput, setAiInput] = useState<string>("");
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [miraActivity, setMiraActivity] = useState<MiraActivityEntry[]>([]);
  const [aiMessages, setAiMessages] = useState<{ role: "user" | "ai"; text: string }[]>([
    {
      role: "ai",
      text: "Hallo! Ich bin Mira. Du kannst mir Befehle geben wie:\n• „Öffne Google“\n• „Suche nach Krafttraining“\n• „Öffne tagesschau.de“\nOder lass dir jede geöffnete Seite zusammenfassen!",
    },
  ]);

  const activeTab = tabs.find((t) => t.id === activeId) || tabs[0];
  // Alo 1.218 + 1.219: Lesezeichen und Leseliste (gerätelokal, ehrlich).
  const [browserExtras, setBrowserExtras] = useState<BrowserExtrasStore>(() =>
    normalizeBrowserExtras(readLocal("browser-extras", emptyBrowserExtras())),
  );
  const [largeText, setLargeText] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [extrasMessage, setExtrasMessage] = useState<string | null>(null);
  // Alo 1.238: konfigurierbare Browser-Startseite (gerätelokal).
  const [startUrlDraft, setStartUrlDraft] = useState<string>(browserExtras.startUrl ?? "");

  const persistBrowserExtras = (next: BrowserExtrasStore) => {
    setBrowserExtras(next);
    writeLocal("browser-extras", next);
  };

  // Alo 1.238: Startseite speichern oder löschen (ehrliche Validierung in der Lib).
  const saveStartUrl = () => {
    const result = setBrowserStartUrl(browserExtras, startUrlDraft);
    if (typeof result === "string") {
      setExtrasMessage(result);
      return;
    }
    persistBrowserExtras(result);
    setExtrasMessage(
      result.startUrl
        ? "Startseite gespeichert."
        : "Startseite gelöscht - die Alo-Startseite bleibt aktiv.",
    );
  };

  const saveActivePage = (kind: "bookmark" | "reading") => {
    if (!activeTab.url) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const result =
      kind === "bookmark"
        ? addBookmark(browserExtras, activeTab.url, activeTab.title, id)
        : addToReadingList(browserExtras, activeTab.url, activeTab.title, id);
    if (typeof result === "string") {
      setExtrasMessage(result);
      return;
    }
    persistBrowserExtras(result);
    setExtrasMessage(
      kind === "bookmark" ? "Lesezeichen gespeichert." : "Zur Leseliste hinzugefügt.",
    );
  };
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const navigationGuard = useRef(createBrowserNavigationGuard()).current;
  const browserFrameRef = useRef<HTMLIFrameElement | null>(null);

  const updateTab = (id: string, patch: Partial<Tab>, isCurrent?: () => boolean) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === id && (!isCurrent || isCurrent()) ? { ...t, ...patch } : t)),
    );
  };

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
    pointMiraPointerAt(document.querySelector(".alo-browser-toolbar input"), label);
  };

  useEffect(() => {
    const pending = takeBrowserOpenUrl();
    if (pending) void openUrl("1", pending, true);
    // Alo 1.238: konfigurierte Startseite öffnen, solange der erste Tab noch leer ist.
    const configuredStart = browserExtras.startUrl;
    if (!pending && configuredStart && tabs[0]?.url === "" && tabs[0]?.mode === "home") {
      void openUrl("1", configuredStart, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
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
        openUrl(activeTabRef.current.id, ev.data.url, true);
      }
      if (ev.data?.type === "ALO_SEARCH" && typeof ev.data.query === "string") {
        runSearch(activeTabRef.current.id, ev.data.query);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLikelyUrl = (val: string) => {
    const trimmed = val.trim();
    if (trimmed.includes(" ")) return false;
    return /^https?:\/\//i.test(trimmed) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(trimmed);
  };

  const normalizeUrl = (val: string) => {
    const trimmed = val.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };

  const buildSafeSrcDoc = (rawHtml: string, baseUrl: string, frameToken: string) => {
    const cleaned = rawHtml
      .replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, "")
      .replace(/<meta[^>]*http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, "");

    const injected = `
    <base href="${baseUrl}">
    <style>html,body{max-width:100vw!important;overflow-x:hidden!important}</style>
    <script>
      var aloFrameToken = ${JSON.stringify(frameToken)};
      document.addEventListener('click', function(e) {
        var a = e.target && e.target.closest ? e.target.closest('a') : null;
        if (a && a.href && /^https?:/i.test(a.href)) {
          e.preventDefault();
          parent.postMessage({ type: 'ALO_NAVIGATE', url: a.href, frameToken: aloFrameToken }, '*');
        }
      }, true);
    </script>
  `;
    if (/<head[^>]*>/i.test(cleaned)) {
      return cleaned.replace(/<head[^>]*>/i, (m) => `${m}${injected}`);
    }
    return `<!DOCTYPE html><html><head>${injected}</head><body>${cleaned}</body></html>`;
  };

  const openGoogleMode = (tabId: string) => {
    navigationGuard.invalidate(tabId);
    updateTab(tabId, {
      title: "Google Suche",
      url: "",
      input: "https://google.com",
      mode: "google",
      loading: false,
      frameToken: "",
    });
  };

  const openUrl = async (
    tabId: string,
    rawTarget: string,
    pushHistory = true,
    historyIndex?: number,
  ) => {
    const targetUrl = normalizeUrl(rawTarget);

    if (SEARCH_DOMAINS.test(targetUrl)) {
      openGoogleMode(tabId);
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
    const isCurrent = navigationGuard.begin(tabId);

    let domain = targetUrl;
    try {
      domain = new URL(targetUrl).hostname.replace(/^www\./, "");
    } catch (_) {
      /* Fallback: volle URL als Titel */
    }

    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        return {
          ...tab,
          url: targetUrl,
          input: targetUrl,
          title: domain,
          loading: true,
          mode: "web",
          htmlDoc: "",
          frameToken: "",
          readerText: "",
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
      return;
    }

    const cachedPage = readCachedBrowserPage(targetUrl);
    let hasUsableHtml = Boolean(cachedPage?.html && !looksLikeJsShell(cachedPage.html));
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
          hasUsableHtml = true;
          const frameToken = crypto.randomUUID();
          updateTab(
            tabId,
            { htmlDoc: buildSafeSrcDoc(html, targetUrl, frameToken), frameToken, mode: "web" },
            isCurrent,
          );
        }
      },
      (reader) => {
        updateTab(
          tabId,
          hasUsableHtml ? { readerText: reader } : { readerText: reader, mode: "reader" },
          isCurrent,
        );
      },
    ).then((page) => {
      if (isCurrent() && (page.html || page.reader)) {
        cacheBrowserPage(targetUrl, page.html, page.reader);
      }
      return page;
    });
    const [page, servedPage] = await Promise.all([pagePromise, miraServePage(targetUrl)]);
    if (!isCurrent()) return;
    const { html: rawHtml, reader: readerTxt } = page;
    const shell = rawHtml ? looksLikeJsShell(rawHtml) : false;
    const frameBlocked = Boolean(servedPage?.frameBlocked);
    const reader = readerTxt || servedPage?.text || "";

    if (rawHtml && !shell && !frameBlocked) {
      const frameToken = crypto.randomUUID();
      updateTab(
        tabId,
        {
          htmlDoc: buildSafeSrcDoc(rawHtml, targetUrl, frameToken),
          frameToken,
          readerText: reader || "Kein separater Reader-Text gefunden.",
          mode: "web",
          notice: "",
          loading: false,
        },
        isCurrent,
      );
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
          notice: frameBlocked ? "Diese Seite blockiert das Einbetten." : "",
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
    const isCurrent = navigationGuard.begin(tabId);

    setTabs((prev) =>
      prev.map((tab) => {
        if (tab.id !== tabId) return tab;
        return {
          ...tab,
          title: `${q} – Suche`,
          input: q,
          url: "",
          mode: "search",
          loading: true,
          frameToken: "",
          aiOverview: "",
          results: [],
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

    const fetchResults = async (): Promise<SearchResult[]> => {
      try {
        const res = await fetchFirstUsable([`https://s.jina.ai/${encodeURIComponent(q)}`], {
          minLength: 40,
          headers: { Accept: "text/plain" },
        });
        const parsed = parseJinaSearchResults(res);
        if (parsed.length > 0) return parsed;
      } catch (_) {
        /* Fallback unten */
      }

      try {
        const wikiRes = await fetch(
          `https://de.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=6&format=json&origin=*`,
        );
        const w = await wikiRes.json();
        return (w[1] || []).map((title: string, i: number) => ({
          title,
          snippet: w[2]?.[i] || "Wikipedia-Artikel im Alo-Browser lesen",
          url: w[3]?.[i] || `https://de.m.wikipedia.org/wiki/${encodeURIComponent(title)}`,
        }));
      } catch (_) {
        return [];
      }
    };

    const [found, overview] = await Promise.all([
      fetchResults(),
      fetchSmartAI(
        "Antworte kompakt in maximal 3 klaren Sätzen auf Deutsch wie Google AI Overview.",
        q,
      ),
    ]);

    updateTab(
      tabId,
      {
        results: found,
        aiOverview: overview,
        readerText:
          `Suche: ${q}\n\n${overview}\n\n` +
          found.map((f) => `${f.title}: ${f.snippet}`).join("\n"),
        loading: false,
      },
      isCurrent,
    );
  };

  // Prüft, ob der Nutzer Mira einen direkten Browser-Befehl gibt ("Öffne Google", "Suche nach X" ...)
  const tryExecuteBrowserCommand = async (rawText: string): Promise<string | null> => {
    const clean = rawText.trim();
    const lower = clean.toLowerCase();

    // 1. "Öffne Google" / "Geh zu Google"
    if (
      /(öffne|oeffne|starte|geh auf|gehe auf|zeig|open)\s+(mir\s+)?(bitte\s+)?google/i.test(
        lower,
      ) ||
      lower === "google"
    ) {
      openGoogleMode(activeTab.id);
      pointMiraPointerAtAddressBar("Öffne Google");
      logMiraActivity("Google-Suche geöffnet");
      if (window.innerWidth < 640) setAiOpen(false);
      return "✅ Ich habe die integrierte Google-Suche für dich geöffnet!";
    }

    // 1b. Browser-Use: Mira bedient fremde Seiten (Links klicken, site-interne Suche)
    const operatesSite =
      Boolean(activeTab.url) &&
      (/^(?:klicke?|durchsuche)\b/i.test(clean) ||
        /^suche\s+(?:auf|im)\s+(?:dieser\s+|der\s+|dem\s+)?(?:seite|website|shop|angebot)\b/i.test(
          clean,
        ) ||
        /^öffne\s+.+\s+auf\s+(?:dieser\s+)?(?:seite|website)\b/i.test(clean));
    if (operatesSite && activeTab.url) {
      const siteAction = await runMiraSiteAction(clean, activeTab.url);
      if (siteAction.kind === "navigated" || siteAction.kind === "search") {
        pointMiraPointerAtAddressBar(siteAction.label);
        logMiraActivity(`${siteAction.label} · ${activeTab.title}`);
        void openUrl(activeTab.id, siteAction.url, true);
        if (window.innerWidth < 640) setAiOpen(false);
        return siteAction.kind === "search"
          ? `🔍 ${siteAction.label} …`
          : `🖱 Ich habe „${siteAction.label}“ geöffnet.`;
      }
      return `⚠️ ${siteAction.kind === "failed" ? siteAction.detail : "Das ging nicht."}`;
    }

    // 2. "Suche nach ..." / "Google nach ..."
    const searchMatch = clean.match(
      /^(?:suche\s+nach|such\s+nach|suche|google\s+nach|finde\s+infos\s+über|recherchiere)\s+(.+)$/i,
    );
    if (searchMatch && searchMatch[1]) {
      const term = searchMatch[1].replace(/^["']|["']$/g, "").trim();
      pointMiraPointerAtAddressBar(`Suche: ${term}`);
      logMiraActivity(`Websuche: „${term}“`);
      runSearch(activeTab.id, term);
      if (window.innerWidth < 640) setAiOpen(false);
      return `🔍 Ich suche im Web nach „${term}“ …`;
    }

    // 3. "Öffne <Website oder bekannter Name>"
    const openMatch = clean.match(/^(?:öffne|oeffne|geh\s+auf|gehe\s+auf|lade|open)\s+(.+)$/i);
    if (openMatch && openMatch[1]) {
      const target = openMatch[1].trim().replace(/[.!?]+$/, "");
      const key = target.toLowerCase().replace(/\s+/g, "");

      if (key.includes("youtube")) {
        pointMiraPointerAtAddressBar("YouTube-Suche");
        logMiraActivity("YouTube-Suche gestartet");
        runSearch(activeTab.id, "YouTube Trends Videos");
        if (window.innerWidth < 640) setAiOpen(false);
        return "🎬 Ich habe YouTube-Treffer geladen (klicke ein Video an, um es direkt abzuspielen).";
      }
      if (KNOWN_SITES[key]) {
        pointMiraPointerAtAddressBar(`Öffne ${target}`);
        logMiraActivity(`Öffne ${target}`);
        openUrl(activeTab.id, KNOWN_SITES[key], true);
        if (window.innerWidth < 640) setAiOpen(false);
        return `🌐 Ich öffne ${target} für dich …`;
      }
      if (isLikelyUrl(target)) {
        pointMiraPointerAtAddressBar(`Öffne ${target}`);
        logMiraActivity(`Öffne ${target}`);
        openUrl(activeTab.id, target, true);
        if (window.innerWidth < 640) setAiOpen(false);
        return `🌐 Ich öffne ${target} …`;
      }
      // Falls keine Domain angegeben ("Öffne Bayern München"), direkt danach suchen!
      pointMiraPointerAtAddressBar(`Suche: ${target}`);
      logMiraActivity(`Websuche: „${target}“`);
      runSearch(activeTab.id, target);
      if (window.innerWidth < 640) setAiOpen(false);
      return `🔍 Ich habe die passenden Ergebnisse zu „${target}“ geöffnet!`;
    }

    return null;
  };

  const askMira = async (promptText?: string) => {
    const q = (promptText ?? aiInput).trim();
    if (!q || aiLoading) return;
    setAiInput("");
    setAiOpen(true);
    setAiMessages((m) => [...m, { role: "user", text: q }]);

    // Erst prüfen, ob es ein Browser-Steuerbefehl ist!
    const commandReply = await tryExecuteBrowserCommand(q);
    if (commandReply) {
      setAiMessages((m) => [...m, { role: "ai", text: commandReply }]);
      return;
    }

    setAiLoading(true);
    let servedText: string | null = null;
    if (!activeTab.readerText && activeTab.url) {
      servedText = await miraServePageText(activeTab.url);
    }
    const context = activeTab.readerText
      ? activeTab.readerText.slice(0, 4500)
      : servedText
        ? servedText.slice(0, 4500)
        : `Aktueller Modus: ${activeTab.mode}, URL: ${activeTab.url || "Startseite"}`;
    if (activeTab.url) logMiraActivity(`Seiteninhalt gelesen: ${activeTab.title}`);

    const answer = await fetchSmartAI(
      "Du bist Mira, der hilfreiche KI-Browser-Agent in der App Alo. Antworte immer auf Deutsch, freundlich, direkt und gut lesbar.",
      `Seiteninhalt:\n${context}\n\nNutzer-Nachricht: ${q}`,
      activeTab.readerText,
    );

    setAiMessages((m) => [...m, { role: "ai", text: answer }]);
    setAiLoading(false);
  };

  const handleBarSubmit = (e: FormEvent) => {
    e.preventDefault();
    const val = activeTab.input.trim();
    if (!val) return;
    if (isLikelyUrl(val)) openUrl(activeTab.id, val, true);
    else runSearch(activeTab.id, val);
  };

  const goBack = () => {
    if (activeTab.historyIndex > 0) {
      const targetIndex = activeTab.historyIndex - 1;
      const target = activeTab.history[targetIndex];
      if (target.kind === "search") runSearch(activeTab.id, target.value, false, targetIndex);
      else openUrl(activeTab.id, target.value, false, targetIndex);
    } else {
      navigationGuard.invalidate(activeTab.id);
      updateTab(activeTab.id, {
        mode: "home",
        url: "",
        input: "",
        title: "Start",
        loading: false,
        frameToken: "",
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
    if (activeTab.url) {
      void openUrl(activeTab.id, activeTab.url, false);
      return;
    }
    navigationGuard.invalidate(activeTab.id);
    updateTab(activeTab.id, {
      mode: "home",
      title: "Start",
      input: "",
      frameToken: "",
      historyIndex: -1,
      notice: "",
      loading: false,
    });
  };

  const addTab = () => {
    const id = String(Date.now());
    setTabs((prev) => [
      ...prev,
      {
        id,
        title: "Start",
        url: "",
        input: "",
        mode: "home",
        htmlDoc: "",
        frameToken: "",
        readerText: "",
        aiOverview: "",
        results: [],
        loading: false,
        history: [],
        historyIndex: -1,
        notice: "",
      },
    ]);
    setActiveId(id);
  };

  useEffect(() => {
    const onBottomTabAction = (event: Event) => {
      switch ((event as CustomEvent<unknown>).detail) {
        case "browser-back":
          goBack();
          break;
        case "browser-forward":
          goForward();
          break;
        case "browser-new-tab":
          addTab();
          break;
        case "browser-mira":
          setAiOpen((open) => !open);
          break;
        default:
          break;
      }
    };
    window.addEventListener("alo-browser-tab", onBottomTabAction);
    return () => window.removeEventListener("alo-browser-tab", onBottomTabAction);
  }, [activeTab, goBack, goForward, addTab]);

  const closeTab = (id: string, e: MouseEvent) => {
    e.stopPropagation();
    navigationGuard.invalidate(id);
    if (tabs.length === 1) {
      updateTab(id, {
        title: "Start",
        url: "",
        input: "",
        mode: "home",
        htmlDoc: "",
        frameToken: "",
        readerText: "",
        loading: false,
        history: [],
        historyIndex: -1,
        notice: "",
      });
      return;
    }
    const rest = tabs.filter((t) => t.id !== id);
    setTabs(rest);
    if (activeId === id) setActiveId(rest[rest.length - 1].id);
  };

  return (
    <div className="alo-browser flex h-screen w-full flex-col bg-background font-sans text-foreground antialiased">
      {/* Tab-Leiste */}
      <div className="alo-browser-tabbar flex items-center gap-1 overflow-x-auto border-b border-border bg-background px-2 pt-2">
        <span className="shrink-0 px-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
          ALO · WEB
        </span>
        {tabs.map((tab) => (
          <div
            key={tab.id}
            onClick={() => setActiveId(tab.id)}
            className={`flex max-w-40 shrink-0 cursor-pointer items-center gap-1.5 rounded-t-xl px-3 py-1.5 text-xs font-medium ${
              tab.id === activeId
                ? "border-x border-t border-border bg-card text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">{tab.title}</span>
            <button
              onClick={(e) => closeTab(tab.id, e)}
              className="rounded p-0.5 hover:bg-muted"
              aria-label={`Tab ${tab.title} schließen`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        <button
          onClick={addTab}
          className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:text-foreground"
          aria-label="Neuen Tab öffnen"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Einzeilige, saubere Mobile-Navigationsleiste */}
      <div className="alo-browser-toolbar flex items-center gap-1.5 border-b border-border bg-card px-2 py-2">
        <button
          onClick={goBack}
          className="shrink-0 rounded-lg p-2 text-muted-foreground hover:text-foreground"
          aria-label="Zurück"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          onClick={goForward}
          disabled={activeTab.historyIndex >= activeTab.history.length - 1}
          className="shrink-0 rounded-lg p-2 text-muted-foreground hover:text-foreground disabled:opacity-30"
          aria-label="Vorwärts"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
        <button
          onClick={reloadActiveTab}
          className="shrink-0 rounded-lg p-2 text-muted-foreground hover:text-foreground"
          aria-label="Neu laden"
        >
          <RotateCw className={`h-4 w-4 ${activeTab.loading ? "animate-spin text-primary" : ""}`} />
        </button>

        <form
          onSubmit={handleBarSubmit}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-1.5 focus-within:border-primary/60"
        >
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
          <input
            type="text"
            value={activeTab.input}
            onChange={(e) => updateTab(activeTab.id, { input: e.target.value })}
            aria-label="Suchen oder URL eingeben"
            placeholder="Suchen oder URL …"
            className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder-muted-foreground focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Los"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>

        <button
          onClick={() => setAiOpen(!aiOpen)}
          aria-pressed={aiOpen}
          className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
            aiOpen
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-foreground hover:bg-accent"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Mira</span>
        </button>

        <button
          onClick={() => {
            setExtrasOpen(!extrasOpen);
            setExtrasMessage(null);
          }}
          aria-pressed={extrasOpen}
          aria-label="Lesezeichen und Leseliste"
          className={`shrink-0 rounded-xl p-2 text-xs font-semibold transition ${
            extrasOpen
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-foreground hover:bg-accent"
          }`}
        >
          <BookOpen className="h-4 w-4" />
        </button>
      </div>

      <div className="shrink-0 overflow-x-auto border-b border-border/80 bg-background px-2 py-1 lg:hidden">
        <BrowserAppNavigation layout="mobile" />
      </div>

      {/* Sub-Bar nur wenn eine Webseite aktiv ist */}
      {activeTab.url && (
        <div className="ws-modes flex items-center justify-between border-b border-border/80 bg-card/60 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-1">
            <button
              aria-pressed={activeTab.mode === "web"}
              onClick={() => updateTab(activeTab.id, { mode: "web" })}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                activeTab.mode === "web" ? "bg-muted text-foreground" : "text-muted-foreground"
              }`}
            >
              <Layout className="h-3.5 w-3.5" /> Web
            </button>
            <button
              aria-pressed={activeTab.mode === "reader"}
              onClick={() => updateTab(activeTab.id, { mode: "reader" })}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                activeTab.mode === "reader" ? "bg-muted text-foreground" : "text-muted-foreground"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> Reader
            </button>
            <button
              aria-pressed={activeTab.mode === "visual"}
              onClick={() => updateTab(activeTab.id, { mode: "visual" })}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium ${
                activeTab.mode === "visual" ? "bg-muted text-foreground" : "text-muted-foreground"
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" /> Visuell
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => saveActivePage("bookmark")}
              aria-label="Seite zu Lesezeichen hinzufügen"
              className="p-1 text-muted-foreground hover:text-foreground"
            >
              <Bookmark className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => saveActivePage("reading")}
              aria-label="Seite zur Leseliste hinzufügen"
              className="p-1 text-muted-foreground hover:text-foreground"
            >
              <BookMarked className="h-3.5 w-3.5" />
            </button>
            <a
              href={activeTab.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 text-muted-foreground hover:text-foreground"
              aria-label="Im neuen Tab öffnen"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* Alo 1.218 + 1.219: Lesezeichen und Leseliste (gerätelokal) */}
      {extrasOpen && (
        <div
          role="region"
          aria-label="Lesezeichen und Leseliste"
          className="ws-library border-b border-border/80 bg-card/40 px-3 py-2 text-xs"
        >
          <p role="status" className="mb-2 text-muted-foreground">
            {extrasMessage ?? "Gespeicherte Seiten bleiben auf diesem Gerät."}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 font-semibold">
                Lesezeichen <span>{browserExtras.bookmarks.length}</span>
              </p>
              {browserExtras.bookmarks.length === 0 ? (
                <AloEmptyState
                  icon={Bookmark}
                  title="Noch keine Lesezeichen."
                  hint="Öffne eine Seite und speichere sie mit dem Lesezeichen-Button."
                />
              ) : (
                <ul className="space-y-1">
                  {browserExtras.bookmarks.map((b) => (
                    <li key={b.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setExtrasMessage(null);
                          void openUrl(activeTab.id, b.url, true);
                        }}
                        title={b.url}
                        className="min-w-0 flex-1 truncate rounded-lg px-1 py-1 text-left hover:text-primary"
                      >
                        {b.title}
                        <small className="block truncate">{b.url}</small>
                      </button>
                      <button
                        type="button"
                        onClick={() => persistBrowserExtras(removeBookmark(browserExtras, b.id))}
                        aria-label={`Lesezeichen ${b.title} entfernen`}
                        className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-1 font-semibold">
                Leseliste <span>{browserExtras.readingList.length}</span>
              </p>
              {browserExtras.readingList.length === 0 ? (
                <AloEmptyState
                  icon={BookOpen}
                  title="Die Leseliste ist leer."
                  hint="Seiten, die du zum späteren Lesen ablegst, erscheinen hier."
                />
              ) : (
                <ul className="space-y-1">
                  {browserExtras.readingList.map((b) => (
                    <li key={b.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setExtrasMessage(null);
                          void openUrl(activeTab.id, b.url, true);
                        }}
                        title={b.url}
                        className="min-w-0 flex-1 truncate rounded-lg px-1 py-1 text-left hover:text-primary"
                      >
                        {b.title}
                        <small className="block truncate">{b.url}</small>
                      </button>
                      <button
                        type="button"
                        onClick={() => persistBrowserExtras(removeReadingItem(browserExtras, b.id))}
                        aria-label={`Leseliste ${b.title} entfernen`}
                        className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Alo 1.238: Startseite konfigurieren (gerätelokal, ehrliche Validierung) */}
          <div className="mt-3">
            <label htmlFor="alo-browser-start-url" className="mb-1 block font-semibold">
              Startseite
            </label>
            <div className="flex gap-2">
              <input
                id="alo-browser-start-url"
                value={startUrlDraft}
                onChange={(e) => setStartUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveStartUrl();
                  }
                }}
                placeholder="https://…"
                aria-label="Startseite des Browsers"
                maxLength={500}
                className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder-muted-foreground focus:border-primary/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={saveStartUrl}
                className="shrink-0 rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
              >
                Speichern
              </button>
            </div>
            <p className="mt-1 text-muted-foreground">
              {browserExtras.startUrl
                ? `Aktuell: ${browserExtras.startUrl}`
                : "Keine Startseite gesetzt - die Alo-Startseite bleibt aktiv."}
            </p>
          </div>
        </div>
      )}

      {/* Hauptbereich */}
      <div className="relative flex flex-1 overflow-hidden">
        <HomeAppMenuSidebar
          ariaLabel="Alo-Browser-Navigation"
          className="hidden w-56 shrink-0 border-r border-border/60 bg-card/40 p-3 lg:block"
        >
          <BrowserAppNavigation layout="sidebar" />
        </HomeAppMenuSidebar>
        <div className="min-w-0 flex-1 overflow-y-auto bg-background">
          {activeTab.loading &&
          !(
            (activeTab.mode === "web" && activeTab.htmlDoc) ||
            (activeTab.mode === "reader" && activeTab.readerText)
          ) ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-sm">Wird im Alo-Browser geladen …</p>
            </div>
          ) : activeTab.mode === "google" ? (
            /* Dedizierte Google-Suchansicht (für "Öffne Google" oder google.com) */
            <div className="ws-google flex min-h-full flex-col items-center justify-center px-5 pb-16">
              <div className="mb-2 text-4xl font-bold tracking-tight">
                <span className="text-blue-400">G</span>
                <span className="text-red-400">o</span>
                <span className="text-amber-300">o</span>
                <span className="text-blue-400">g</span>
                <span className="text-emerald-400">l</span>
                <span className="text-red-400">e</span>
                <span className="ml-2 align-middle text-xs font-semibold text-muted-foreground">
                  via Alo
                </span>
              </div>
              <p className="mb-6 text-xs text-muted-foreground">
                Ungesperrte Web-Suche mit KI-Zusammenfassung
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!boxQuery.trim()) return;
                  runSearch(activeTab.id, boxQuery);
                  setBoxQuery("");
                }}
                className="flex w-full max-w-md items-center gap-3 rounded-full border border-border bg-card px-4 py-3 shadow-xl focus-within:border-primary"
              >
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  autoFocus
                  value={boxQuery}
                  onChange={(e) => setBoxQuery(e.target.value)}
                  aria-label="Auf Google suchen"
                  placeholder="Auf Google suchen …"
                  className="w-full bg-transparent text-sm text-foreground placeholder-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground"
                >
                  Suchen
                </button>
              </form>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {["Push-Up Trainingsplan", "KI News 2026", "Gesunde Ernährung Muskelaufbau"].map(
                  (sample) => (
                    <button
                      key={sample}
                      onClick={() => runSearch(activeTab.id, sample)}
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground hover:border-foreground/40"
                    >
                      {sample}
                    </button>
                  ),
                )}
              </div>
            </div>
          ) : activeTab.mode === "home" ? (
            /* Alo Startseite */
            <div className="studio-web mx-auto max-w-xl px-5 py-9">
              <svg aria-hidden="true" viewBox="0 0 112 86" className="studio-globe">
                <g
                  transform="rotate(-24 56 43)"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                >
                  <circle cx="56" cy="43" r="39" />
                  <ellipse cx="56" cy="43" rx="22" ry="39" />
                  <path d="M17 43h78M56 4v78M23 23q33 12 66 0M23 63q33-12 66 0" />
                  <path d="M17 38C-30 65 150 65 95 38" strokeWidth="3" />
                </g>
              </svg>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Wohin geht’s?
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Suche im Web oder öffne eine Adresse.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!boxQuery.trim()) return;
                  if (isLikelyUrl(boxQuery)) openUrl(activeTab.id, boxQuery, true);
                  else runSearch(activeTab.id, boxQuery);
                  setBoxQuery("");
                }}
                className="mt-6 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-lg focus-within:border-primary"
              >
                <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  value={boxQuery}
                  onChange={(e) => setBoxQuery(e.target.value)}
                  aria-label="Im Web suchen oder Adresse eingeben"
                  placeholder="Im Web suchen oder Adresse eingeben …"
                  className="w-full bg-transparent text-sm text-foreground placeholder-muted-foreground focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background"
                >
                  Start
                </button>
              </form>

              <div className="mt-6 grid grid-cols-2 gap-3">
                {QUICK_LINKS.map((item) => (
                  <button
                    key={item.num}
                    onClick={() =>
                      item.special === "google"
                        ? openGoogleMode(activeTab.id)
                        : openUrl(activeTab.id, item.url || "", true)
                    }
                    className="rounded-2xl border border-border bg-card p-4 text-left transition hover:border-foreground/40"
                  >
                    <span className="font-mono text-xs text-primary">{item.num}</span>
                    <div className="mt-1 text-sm font-semibold text-foreground">{item.title}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : activeTab.mode === "search" ? (
            /* Suchergebnisse */
            <div className="ws-results mx-auto max-w-3xl space-y-4 px-4 py-5">
              <h2>Suchergebnisse · {activeTab.results.length}</h2>
              {activeTab.aiOverview && (
                <div className="rounded-2xl border border-primary/30 bg-card p-4">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <Sparkles className="h-3.5 w-3.5" /> Mira Direkt-Antwort
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {activeTab.aiOverview}
                  </p>
                </div>
              )}

              <div className="space-y-2.5">
                {activeTab.results.map((r, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => openUrl(activeTab.id, r.url, true)}
                    className="cursor-pointer rounded-2xl border border-border bg-card p-4 transition hover:border-foreground/40"
                  >
                    <div className="truncate text-xs text-primary">{r.url}</div>
                    <div className="mt-0.5 text-base font-semibold text-foreground">{r.title}</div>
                    <p className="mt-1 text-xs text-muted-foreground">{r.snippet}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : activeTab.mode === "web" && activeTab.htmlDoc ? (
            <iframe
              ref={browserFrameRef}
              srcDoc={activeTab.htmlDoc}
              title={activeTab.title}
              className="h-full w-full border-none bg-white"
              sandbox="allow-scripts allow-forms allow-popups"
            />
          ) : activeTab.mode === "visual" && activeTab.url ? (
            <div className="ws-visual mx-auto max-w-4xl space-y-3 p-4">
              <img
                src={`https://image.thum.io/get/width/1200/noanimate/${activeTab.url}`}
                alt={activeTab.title}
                loading="lazy"
                decoding="async"
                className="w-full rounded-xl border border-border bg-card"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                <p className="text-xs text-muted-foreground">
                  Vorschau · Über den Pfeil oben öffnest du die Originalseite.
                </p>
              </div>
            </div>
          ) : (
            <div className="ws-reader mx-auto max-w-3xl px-5 py-6">
              <div className="mb-5 flex items-center justify-between gap-2 border-b border-border pb-4">
                <button
                  className="ws-type"
                  aria-label="Größere Schrift"
                  aria-pressed={largeText}
                  onClick={() => setLargeText(!largeText)}
                >
                  Aa
                </button>
                <button
                  onClick={() => askMira("Fasse diese Seite in 5 kurzen Stichpunkten zusammen.")}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Zusammenfassen
                </button>
              </div>
              {activeTab.notice && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                  <p className="text-xs text-muted-foreground">{activeTab.notice}</p>
                </div>
              )}
              <h2 className="break-words">{activeTab.title}</h2>
              <article
                style={{ fontSize: largeText ? "1.35rem" : "1.06rem" }}
                className="whitespace-pre-wrap text-sm leading-relaxed text-foreground"
              >
                {activeTab.readerText || "Kein Seiteninhalt gefunden."}
              </article>
            </div>
          )}
        </div>

        {/* Mira Agenten- & Seiten-KI Panel */}
        {aiOpen && (
          <aside
            className="alo-browser-mira-panel absolute inset-0 z-20 flex flex-col border-l border-border bg-background sm:static sm:w-80 sm:bg-card md:w-96"
            aria-label="Mira Browser-Agent"
          >
            <div className="flex items-center justify-between border-b border-border bg-card p-3.5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-primary">
                  MIRA · BROWSER-AGENT
                </div>
                <div className="text-xs text-muted-foreground">
                  Steuert Web, Suche &amp; Zusammenfassungen
                </div>
              </div>
              <button
                onClick={() => setAiOpen(false)}
                className="rounded-lg bg-muted p-1.5 text-foreground"
                aria-label="Mira-Panel schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-b border-border bg-card/50 p-2.5">
              <button
                onClick={() => askMira("Öffne Google")}
                className="shrink-0 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
              >
                ⚡ Öffne Google
              </button>
              <button
                onClick={() => askMira("Fasse die aktuelle Seite kurz zusammen.")}
                className="shrink-0 rounded-lg bg-muted px-2.5 py-1 text-xs text-foreground"
              >
                Zusammenfassen
              </button>
              <button
                onClick={() => askMira("Öffne Tagesschau")}
                className="shrink-0 rounded-lg bg-muted px-2.5 py-1 text-xs text-foreground"
              >
                ⚡ Tagesschau
              </button>
            </div>

            <div className="alo-browser-mira-activity border-b border-border bg-card/50 px-3.5 py-2.5">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <Activity className="h-3 w-3" /> Was Mira macht
              </div>
              {miraActivity.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Noch keine Aktion – gib Mira einen Befehl.
                </p>
              ) : (
                <ul className="space-y-1">
                  {miraActivity.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 text-xs text-foreground">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {new Date(entry.at).toLocaleTimeString("de-DE", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="truncate">{entry.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs leading-relaxed">
              {aiMessages.map((m, i) => (
                <div
                  key={i}
                  className={`whitespace-pre-wrap rounded-2xl p-3 ${
                    m.role === "user"
                      ? "ml-10 bg-foreground font-medium text-background"
                      : "mr-6 border border-border bg-card text-foreground"
                  }`}
                >
                  {m.text}
                </div>
              ))}
              {aiLoading && (
                <div className="flex items-center gap-2 p-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Mira arbeitet …
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askMira();
              }}
              className="flex gap-2 border-t border-border bg-card p-3"
            >
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                aria-label="Mira-Befehl oder Frage"
                placeholder="Befehl („Öffne Google“) oder Frage …"
                className="flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-xs text-foreground placeholder-muted-foreground focus:border-primary/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="rounded-xl bg-primary p-2.5 font-semibold text-primary-foreground disabled:opacity-40"
                aria-label="Senden"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
