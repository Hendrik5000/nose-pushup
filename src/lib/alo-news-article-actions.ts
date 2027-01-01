import type { ResearchArticle } from "./alo-news-research";
import { isAloRouteSessionCurrent } from "./alo-auth-session";
import { saveAloSharedCopy } from "./alo-share-copy";

/** Retain the AI label and actual numbered links, not crawled excerpts or private context. */
export function newsArticleCopyText(article: ResearchArticle): string {
  return [
    article.title,
    "KI-Artikel von Mira · Aussagen und Aktualität sind nicht unabhängig verifiziert.",
    ...article.paragraphs.map(
      (paragraph) => `${paragraph.text} ${paragraph.sources.map((id) => `[${id}]`).join(" ")}`,
    ),
    "Quellen:",
    ...article.sources.map(
      (source) =>
        `[${source.id}] ${source.title} – ${source.url} (${source.kind === "page" ? "Seitenauszug" : "Suchauszug"})`,
    ),
  ].join("\n\n");
}

/** Explicit, synchronous, account-and-epoch scoped write to the existing capture workspace. */
export function saveNewsArticleCopy(
  article: ResearchArticle,
  scope: { userId: string; ownerEpoch: number },
  requestId: string,
) {
  if (!isAloRouteSessionCurrent(scope.userId, scope.ownerEpoch))
    throw new Error("Alo-Konto wurde gewechselt.");
  return saveAloSharedCopy({
    userId: scope.userId,
    title: article.title,
    text: newsArticleCopyText(article),
    source: "Alo News",
    requestId,
  });
}
