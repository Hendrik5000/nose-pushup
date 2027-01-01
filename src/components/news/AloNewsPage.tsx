import { useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  ChevronRight,
  Megaphone,
  Newspaper,
  Search,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react";
import "./alo-news-design.css";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraNewsResearch } from "./MiraNewsResearch";
import { usePostfach } from "@/components/postfach/PostfachProvider";
import { isAloRouteSessionCurrent } from "@/lib/alo-auth-session";
import { getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  ALO_CODE_NEWS,
  ALO_NEWS_ARCHIVE_AS_OF,
  ALO_NEWS_QUERY_MAX,
  NEWS_CATEGORY_LABEL,
  NEWS_FILTERS,
  codeNewsSource,
  filterAloNews,
  formatAloNewsDate,
  officialNews,
  type AloNewsItem,
  type NewsCategory,
  type NewsFilter,
} from "@/lib/alo-news";

const categoryIcons: Record<NewsCategory, typeof Newspaper> = {
  announcement: Megaphone,
  event: CalendarDays,
  feature: Sparkles,
  improvement: Zap,
};

function NewsArticle({ item }: { item: AloNewsItem }) {
  const Icon = categoryIcons[item.category];
  return (
    <article data-news-entry="" className="min-w-0 space-y-2 rounded-2xl bg-card px-3 py-3.5">
      <div className="flex items-start gap-3">
        <span className="alo-news-category-icon" data-category={item.category} aria-hidden="true">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="font-semibold">{NEWS_CATEGORY_LABEL[item.category]}</span>
            <time dateTime={item.date}>{formatAloNewsDate(item.date)}</time>
          </div>
          <h3 className="mt-1 break-words text-base font-semibold leading-snug">{item.title}</h3>
        </div>
      </div>
      <p className="break-words text-sm leading-5 text-muted-foreground">{item.summary}</p>
      <p className="text-xs text-muted-foreground">
        {item.source === "postfach"
          ? "Offizielle Alo-Mitteilung"
          : "Code-Merge · kein Live-Nachweis"}
      </p>
      {item.source === "code" && (
        <details className="alo-fold">
          <summary className="min-h-11 cursor-pointer text-sm font-medium">
            Mehr erfahren<span className="sr-only">: {item.title}</span>
          </summary>
          <div className="space-y-3 pt-2">
            <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
              {item.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                to={item.route}
                className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4"
              >
                {item.routeLabel}
                <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
              <a
                href={codeNewsSource(item.pr)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
              >
                Quelle: GitHub #{item.pr}
                <span className="sr-only"> (neuer Tab)</span>
              </a>
            </div>
          </div>
        </details>
      )}
    </article>
  );
}

export function AloNewsPage({ userId, ownerEpoch }: { userId: string; ownerEpoch: number }) {
  const postfach = usePostfach();
  const currentEpoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const scopeCurrent = currentEpoch === ownerEpoch && isAloRouteSessionCurrent(userId, ownerEpoch);
  const [filter, setFilter] = useState<NewsFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const confirmed = Boolean(postfach.syncStatus.lastConfirmed);
  const accountNews = officialNews(postfach.items, {
    currentOwner: scopeCurrent ? userId : null,
    sourceOwner: postfach.userId,
    confirmed: confirmed && postfach.available && !postfach.isGuest,
  });
  const entries = filterAloNews([...accountNews, ...ALO_CODE_NEWS], filter, query);
  return (
    <main
      className="alo-news-page mx-auto w-full max-w-3xl space-y-3 px-4 py-3"
      aria-labelledby="alo-news-title"
      data-alo-menu-surface="true"
    >
      <AppPageHeader titleId="alo-news-title" title="Alo News" subtitle="Updates & Events" />
      {scopeCurrent && (
        <MiraNewsResearch
          key={ownerEpoch}
          userId={userId}
          ownerEpoch={ownerEpoch}
          guest={postfach.isGuest}
        />
      )}
      <nav className="alo-news-links grid grid-cols-2 gap-2" aria-label="News-Schnellzugriff">
        <Link
          to="/season"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl bg-muted/50 px-3 py-2 text-sm font-semibold hover:bg-muted"
        >
          <CalendarDays className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">Saison &amp; Alo-Events</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
        <Link
          to="/postfach"
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl bg-muted/50 px-3 py-2 text-sm font-semibold hover:bg-muted"
        >
          <Newspaper className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">Postfach</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </nav>
      <section className="space-y-2.5" aria-labelledby="alo-news-feed-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="alo-news-feed-title" className="text-lg font-semibold">
            Neues von Alo
          </h2>
          <button
            type="button"
            aria-label="Beiträge filtern"
            aria-expanded={filterOpen}
            aria-controls="alo-news-filter-controls"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-muted/50 px-3 text-sm font-medium hover:bg-muted"
            onClick={() => setFilterOpen((value) => !value)}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filter
            {(filter !== "all" || query.trim()) && (
              <span className="rounded-full bg-foreground px-1.5 text-xs text-background">
                aktiv
              </span>
            )}
          </button>
        </div>
        <div id="alo-news-filter-controls" hidden={!filterOpen} className="space-y-2">
          <label className="alo-news-feed-search flex min-h-11 items-center gap-2 rounded-full bg-muted/60 px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">News durchsuchen</span>
            <input
              type="search"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              placeholder="News durchsuchen"
              maxLength={ALO_NEWS_QUERY_MAX}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-1" role="group" aria-label="News-Kategorie">
            {NEWS_FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                className={`min-h-11 rounded-full px-2.5 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${filter === id ? "bg-foreground text-background" : "bg-muted/50 text-foreground hover:bg-muted"}`}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {(filter === "all" || filter === "announcement") &&
          (!scopeCurrent ||
            postfach.isGuest ||
            (postfach.loading && !confirmed) ||
            !postfach.available ||
            postfach.syncStatus.failed ||
            (filter === "announcement" && !accountNews.length)) && (
            <p role="status" className="text-xs leading-5 text-muted-foreground">
              {!scopeCurrent
                ? "Konto wird aktualisiert …"
                : postfach.isGuest
                  ? "Offizielle Mitteilungen gibt es für registrierte Konten."
                  : postfach.loading && !confirmed
                    ? "Offizielle Mitteilungen werden geladen …"
                    : !postfach.available || postfach.syncStatus.failed
                      ? confirmed && postfach.available
                        ? "Mitteilungen: letzter bestätigter Stand. Aktualisierung nicht möglich."
                        : "Offizielle Mitteilungen sind gerade nicht verfügbar."
                      : "Keine offiziellen Mitteilungen im geladenen Postfach."}
            </p>
          )}
        <p role="status" className="sr-only">
          {entries.length} {entries.length === 1 ? "Beitrag" : "Beiträge"}
        </p>
        {entries.length > 0 ? (
          <div className="alo-news-articles grid min-w-0 gap-3">
            {entries.map((item) => (
              <NewsArticle key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-border px-4 py-5 text-sm text-muted-foreground">
            Keine passenden Beiträge. Wähle eine andere Kategorie oder ändere deine Suche.
          </p>
        )}
        <details className="text-xs leading-5 text-muted-foreground">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">
            Quellen &amp; Archivstand
          </summary>
          <p>
            Code-Archiv: Stand {formatAloNewsDate(ALO_NEWS_ARCHIVE_AS_OF)} · Die Datumsangaben
            bezeichnen den Merge in main, nicht die Live-Veröffentlichung. Offizielle Mitteilungen
            stammen ausschließlich aus deinem Postfach; private Aktivitäten bleiben dort.
          </p>
        </details>
      </section>
    </main>
  );
}
