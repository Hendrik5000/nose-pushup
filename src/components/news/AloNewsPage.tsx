import { useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronRight, Newspaper, Search } from "lucide-react";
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
  type NewsFilter,
} from "@/lib/alo-news";

function NewsArticle({ item }: { item: AloNewsItem }) {
  return (
    <article className="min-w-0 space-y-3 rounded-2xl border border-border bg-card px-4 py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="rounded-full bg-muted px-2.5 py-1 font-semibold text-foreground">
          {NEWS_CATEGORY_LABEL[item.category]}
        </span>
        <time dateTime={item.date}>{formatAloNewsDate(item.date)}</time>
        <span>
          {item.source === "postfach" ? "Offizielle Alo-Mitteilung" : "In main aufgenommen"}
        </span>
      </div>
      <h3 className="break-words text-lg font-semibold leading-snug">{item.title}</h3>
      <p className="break-words text-sm leading-6 text-muted-foreground">{item.summary}</p>
      {item.source === "code" && (
        <details className="alo-fold">
          <summary className="min-h-11 cursor-pointer">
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
      className="alo-news-page mx-auto w-full max-w-3xl space-y-5 px-4 py-4"
      aria-labelledby="alo-news-title"
      data-alo-menu-surface="true"
    >
      <AppPageHeader titleId="alo-news-title" title="Alo News" subtitle="Updates & Events" />
      <section className="space-y-3" aria-labelledby="alo-news-discovery-title">
        <div className="flex items-start gap-3">
          <Newspaper className="mt-1 size-6 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="alo-news-discovery-title" className="text-xl font-bold">
              Was gibt es Neues?
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Offizielle Mitteilungen und ausgewählte, belegte Änderungen an Alo. Private
              Postfach-Aktivitäten bleiben im Postfach.
            </p>
          </div>
        </div>
        <div className="alo-news-links grid gap-2 sm:grid-cols-2">
          <Link
            to="/season"
            className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl border border-border px-3 py-3 hover:bg-muted"
          >
            <CalendarDays className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Saison &amp; Alo-Events</span>
              <span className="block text-xs text-muted-foreground">
                Zur bestehenden Saison-Übersicht
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
          <Link
            to="/postfach"
            className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl border border-border px-3 py-3 hover:bg-muted"
          >
            <Newspaper className="size-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Postfach</span>
              <span className="block text-xs text-muted-foreground">
                Offizielle Meldungen und persönliche Aktivitäten
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>
      {scopeCurrent && (
        <MiraNewsResearch
          key={ownerEpoch}
          userId={userId}
          ownerEpoch={ownerEpoch}
          guest={postfach.isGuest}
        />
      )}
      <section className="space-y-3" aria-labelledby="alo-news-feed-title">
        <h2 id="alo-news-feed-title" className="text-lg font-semibold">
          Beiträge
        </h2>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3">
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
        <div className="flex flex-wrap gap-2" role="group" aria-label="News-Kategorie">
          {NEWS_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className={`min-h-11 rounded-full border border-border px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${filter === id ? "bg-foreground text-background" : "bg-background text-foreground hover:bg-muted"}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {(filter === "all" || filter === "announcement") && (
          <p role="status" className="text-sm leading-6 text-muted-foreground">
            {!scopeCurrent
              ? "Konto wird aktualisiert …"
              : postfach.isGuest
                ? "Offizielle Postfach-Mitteilungen stehen registrierten Konten zur Verfügung."
                : postfach.loading && !confirmed
                  ? "Offizielle Mitteilungen werden geladen …"
                  : !postfach.available || postfach.syncStatus.failed
                    ? confirmed && postfach.available
                      ? "Mitteilungen: letzter bestätigter Stand. Die Aktualisierung war gerade nicht möglich."
                      : "Offizielle Mitteilungen sind gerade nicht verfügbar."
                    : accountNews.length
                      ? "Offizielle Mitteilungen stammen aus deinem Postfach."
                      : "Es sind keine offiziellen Mitteilungen im geladenen Postfach."}
          </p>
        )}
        <p className="text-xs leading-5 text-muted-foreground">
          Code-Archiv: Stand {formatAloNewsDate(ALO_NEWS_ARCHIVE_AS_OF)} · Die Datumsangaben
          bezeichnen den Merge in main, nicht die Live-Veröffentlichung.
        </p>
        <p role="status" className="text-sm font-medium">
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
      </section>
    </main>
  );
}
