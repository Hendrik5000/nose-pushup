import {
  FEATURE_RELEASE_BODY_MAX,
  FEATURE_RELEASE_TITLE_MAX,
  isSafeFeatureDigestText,
} from "./feature-release-digest";
import type { PostfachItem } from "./friends/postfach";
import { isUuid } from "./friends/rpc";

export type NewsCategory = "announcement" | "feature" | "event" | "improvement";
export type NewsFilter = "all" | NewsCategory;

export const NEWS_FILTERS: readonly { id: NewsFilter; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "announcement", label: "Mitteilungen" },
  { id: "feature", label: "Funktionen" },
  { id: "event", label: "Events" },
  { id: "improvement", label: "Verbesserungen" },
];

export const NEWS_CATEGORY_LABEL: Record<NewsCategory, string> = {
  announcement: "Mitteilung",
  feature: "Funktion",
  event: "Event",
  improvement: "Verbesserung",
};

type NewsBase = {
  id: string;
  category: NewsCategory;
  title: string;
  summary: string;
  date: string;
};

export type CodeNews = NewsBase & {
  source: "code";
  category: Exclude<NewsCategory, "announcement">;
  pr: number;
  commit: string;
  details: readonly string[];
  route: "/ai" | "/areas" | "/tools" | "/games" | "/season";
  routeLabel: string;
};
type Announcement = NewsBase & { source: "postfach"; category: "announcement" };
export type AloNewsItem = CodeNews | Announcement;

/**
 * Editorial selection of merged changes. Dates are GitHub merge timestamps, not
 * inferred production publish times. The source URL is derived from a fixed public repo.
 * Keep planned work and unmerged pull requests out of this archive.
 */
export const ALO_CODE_NEWS: readonly CodeNews[] = [
  {
    id: "pr-1042",
    source: "code",
    category: "event",
    title: "Sieben Events im Alo-Saisonkalender",
    summary: "Saisonale Aktivitäten kehren jährlich zurück und haben eigene Zeitfenster.",
    date: "2027-01-01T00:01:11Z",
    pr: 1042,
    commit: "07a439b5192aaf16311bc9a7c79ceac440a37192",
    details: [
      "Silvester, Valentinswoche, Ostern, Community-Woche, Sommerfest, Halloween und Weihnachten.",
      "Eigene Aktivitäten wie Eiersuche, Adventskalender, Quiz und Memory gehören zum jeweiligen Event.",
      "Die Zeitfenster folgen Berliner Ortszeit. Persönliche Event-Abzeichen bleiben lokal, ohne XP- oder Münzvergabe.",
    ],
    route: "/season",
    routeLabel: "Alo-Events ansehen",
  },
  {
    id: "pr-1036",
    source: "code",
    category: "feature",
    title: "Spotlight rechnet direkt in der Suche",
    summary: "Berechnungen, Prozente und Einheitenumrechnungen erscheinen bereits beim Eingeben.",
    date: "2026-12-31T23:34:04Z",
    pr: 1036,
    commit: "972012c59762bfa3d28242ab8fcffca3e2b5c8e8",
    details: [
      "Rechenausdrücke mit Klammern und Dezimalkommas werden lokal ausgewertet.",
      "Einheiten und Temperaturen lassen sich umrechnen; die Ergebnisse können bewusst kopiert werden.",
      "Die Suche bleibt kostenlos und benötigt für diese Antworten weder Internet noch eine KI-Anfrage.",
    ],
    route: "/areas",
    routeLabel: "Spotlight ausprobieren",
  },
  {
    id: "pr-1041",
    source: "code",
    category: "event",
    title: "Silvester in Alo",
    summary: "Ein Hinweis auf Miras Startseite zählt bis Mitternacht und begrüßt das neue Jahr.",
    date: "2026-12-31T23:20:10Z",
    pr: 1041,
    commit: "077e9b13f0862fd9a48a95a37f300b3187300ea7",
    details: [
      "Der Countdown richtet sich nach Berliner Ortszeit.",
      "Der damals eingeführte Event-Hinweis lief bis 2. Januar 2027, 00:00 Uhr (Berlin) und ließ sich schließen.",
    ],
    route: "/ai",
    routeLabel: "Mira öffnen",
  },
  {
    id: "pr-1040",
    source: "code",
    category: "feature",
    title: "Timer und Stoppuhr auf der Alo-Insel",
    summary:
      "Zeit messen, pausieren und erneut starten – direkt auf der Insel oder im Kontrollzentrum.",
    date: "2026-12-31T23:07:48Z",
    pr: 1040,
    commit: "94355a3ceb0e23183e094e9430a6c3afe739d4d8",
    details: [
      "Timer und Stoppuhr bleiben auf diesem Gerät nach dem Neuladen erhalten.",
      "Die Anzeige lässt sich auch zur Seite wischen. Bei offenem Mikrofon bleibt sie sichtbar.",
      "Ein Timer klingelt nur, solange Alo offen ist.",
    ],
    route: "/ai",
    routeLabel: "Alo-Insel ansehen",
  },
  {
    id: "pr-1035",
    source: "code",
    category: "feature",
    title: "42 Alo-Werkzeuge mit Mira öffnen",
    summary:
      "Mira erkennt echte Werkzeugziele über den Chat, Slash-Befehle und den Agenten-Katalog.",
    date: "2026-12-31T22:46:35Z",
    pr: 1035,
    commit: "143653cadf0bd964d5f2885f1a90ec08a4ad2df2",
    details: [
      "Die registrierten Werkzeuge, Arbeitsbereiche und Studios werden tatsächlich geöffnet.",
      "Vorgeschlagene und historische Aktionen bleiben bis zur Auswahl passiv. Admin-Werkzeuge sind davon ausgeschlossen.",
    ],
    route: "/ai",
    routeLabel: "Bei Mira ausprobieren",
  },
  {
    id: "pr-1034",
    source: "code",
    category: "feature",
    title: "Deine Werkzeug-Favoriten",
    summary:
      "Merke dir bis zu sechs Werkzeuge und finde die globale Suche direkt in der App-Bibliothek.",
    date: "2026-12-31T22:33:48Z",
    pr: 1034,
    commit: "6ca71e21e7bce24e7268a0c3a2b74fc3d4eaa1bb",
    details: [
      "Favoriten werden zuerst gezeigt; kürzlich geöffnete Werkzeuge werden nicht doppelt aufgeführt.",
      "Die Auswahl bleibt auf dem Gerät getrennt nach Alo-Konto gespeichert.",
    ],
    route: "/tools",
    routeLabel: "Werkzeuge öffnen",
  },
  {
    id: "pr-1033",
    source: "code",
    category: "improvement",
    title: "Ein gemeinsamer Werkzeug-Katalog",
    summary: "Kleine Werkzeuge, Arbeitsbereiche und Studios sind über dieselbe Suche erreichbar.",
    date: "2026-12-31T22:11:30Z",
    pr: 1033,
    commit: "6fff272ab3ddd871e4137b6bb39ef01cdd8b10c4",
    details: [
      "Die Suche öffnet vorhandene Funktionen über ihre registrierten Ziele.",
      "Mira kann die tatsächliche Werkzeugliste ohne zusätzliche KI-Anfrage nennen.",
    ],
    route: "/areas",
    routeLabel: "App-Bibliothek öffnen",
  },
  {
    id: "pr-1029",
    source: "code",
    category: "improvement",
    title: "Neonhain-Spielstand lokal sichern",
    summary: "Der vorhandene automatische Spielstand lässt sich als Datei sichern.",
    date: "2026-12-31T20:33:51Z",
    pr: 1029,
    commit: "a69d56a808e1e6e44f75a01030b89edd5628ed26",
    details: [
      "Ein gültiger Stand kann anschließend in einen freien manuellen Slot importiert werden.",
      "Der vorhandene automatische Stand wird bei der Sicherung nicht überschrieben; keine Cloud-Übertragung.",
    ],
    route: "/games",
    routeLabel: "Spiele öffnen",
  },
];

export const ALO_NEWS_ARCHIVE_AS_OF = ALO_CODE_NEWS[0].date;
export const ALO_NEWS_QUERY_MAX = 100;

export function codeNewsSource(pr: number): string {
  return `https://github.com/Hendrik5000/nose-pushup/pull/${pr}`;
}

/** Reuse only already-delivered official digests for the current authenticated account.
 * Never expose sender IDs, avatars, references, private messages or read state. */
export function officialNews(
  items: readonly PostfachItem[],
  scope: { currentOwner: string | null; sourceOwner: string | null; confirmed: boolean },
): Announcement[] {
  if (!scope.currentOwner || scope.currentOwner !== scope.sourceOwner || !scope.confirmed)
    return [];
  const seen = new Set<string>();
  const announcements: Announcement[] = [];
  for (const item of items.slice(0, 100)) {
    if (
      item.kind !== "feature_release" ||
      item.fromUserId !== null ||
      !isUuid(item.refId) ||
      seen.has(item.refId) ||
      !isSafeFeatureDigestText(item.featureTitle, FEATURE_RELEASE_TITLE_MAX) ||
      !isSafeFeatureDigestText(item.featureBody, FEATURE_RELEASE_BODY_MAX) ||
      !Number.isFinite(Date.parse(item.createdAt))
    )
      continue;
    seen.add(item.refId);
    announcements.push({
      id: `announcement-${announcements.length}`,
      source: "postfach",
      category: "announcement",
      title: item.featureTitle.trim(),
      summary: item.featureBody.trim(),
      date: item.createdAt,
    });
  }
  return announcements;
}

function normalized(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "");
}

/** Search and order on the device, with no external query or account persistence. */
export function filterAloNews(
  items: readonly AloNewsItem[],
  filter: NewsFilter,
  query: string,
): AloNewsItem[] {
  const words = normalized(query.slice(0, ALO_NEWS_QUERY_MAX)).trim().split(/\s+/).filter(Boolean);
  return items
    .filter((item) => {
      if (filter !== "all" && item.category !== filter) return false;
      const text = normalized(
        [
          item.title,
          item.summary,
          NEWS_CATEGORY_LABEL[item.category],
          ...(item.source === "code" ? item.details : []),
        ].join(" "),
      );
      return words.every((word) => text.includes(word));
    })
    .sort(
      (a, b) => Date.parse(b.date) - Date.parse(a.date) || a.title.localeCompare(b.title, "de-DE"),
    );
}

const newsDate = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "long",
  timeZone: "Europe/Berlin",
});
export function formatAloNewsDate(iso: string): string {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? newsDate.format(date) : "Datum unbekannt";
}
