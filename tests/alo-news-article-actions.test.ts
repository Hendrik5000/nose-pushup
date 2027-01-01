import assert from "node:assert/strict";
import { test } from "node:test";
import { newsArticleCopyText, saveNewsArticleCopy } from "../src/lib/alo-news-article-actions";
import type { ResearchArticle } from "../src/lib/alo-news-research";
import { getAloOwner, getAloOwnerEpoch, listAlo, setAloOwner } from "../src/lib/alo-store";

const article: ResearchArticle = {
  title: "Raumfahrt im Überblick",
  paragraphs: [{ text: "Das Testprojekt erforscht den Weltraum.", sources: [1] }],
  sources: [
    {
      id: 1,
      title: "Testquelle",
      url: "https://example.org/space",
      excerpt: "ROHER AUSZUG – NICHT KOPIEREN",
      kind: "page",
    },
  ],
};

test("article copy retains citation numbers, actual links and AI caveat, excluding crawled excerpts", () => {
  const text = newsArticleCopyText(article);
  assert.match(text, /KI-Artikel von Mira/);
  assert.match(text, /Weltraum\. \[1\]/);
  assert.match(text, /\[1\] Testquelle – https:\/\/example\.org\/space/);
  assert.doesNotMatch(text, /ROHER AUSZUG/);
});

test("News saves only explicitly, once per article and only in the current account epoch", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  const previous = getAloOwner();
  const fakeWindow = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  try {
    setAloOwner("news-account-a");
    const scope = { userId: "news-account-a", ownerEpoch: getAloOwnerEpoch() };
    assert.deepEqual(listAlo("capture", scope.userId), []);
    const first = saveNewsArticleCopy(article, scope, "article-one");
    assert.equal(first.body.source, "Alo News");
    assert.equal(first.body.text, newsArticleCopyText(article));
    assert.equal(first.id, saveNewsArticleCopy(article, scope, "article-one").id);
    assert.equal(listAlo("capture", scope.userId).length, 1);
    setAloOwner("news-account-b");
    assert.throws(() => saveNewsArticleCopy(article, scope, "article-two"), /gewechselt/);
    assert.deepEqual(listAlo("capture", "news-account-b"), []);
    setAloOwner("news-account-a");
    assert.throws(() => saveNewsArticleCopy(article, scope, "article-two"), /gewechselt/);
    assert.equal(listAlo("capture", scope.userId).length, 1);
  } finally {
    setAloOwner(previous);
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
