import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NEWS_ARTICLE_SYSTEM,
  normalizeNewsTopic,
  parseNewsArticle,
  researchAloNews,
  type ResearchSource,
} from "../src/lib/alo-news-research";

const article = JSON.stringify({
  title: "Raumfahrt im Überblick",
  paragraphs: [
    { text: "Dieses öffentliche Raumfahrtprojekt untersucht das All.", sources: [1] },
    { text: "Die Forschung untersucht wissenschaftliche Fragestellungen.", sources: [2] },
  ],
});
const page =
  "Ein öffentlicher Testbericht über ein Raumfahrtprojekt und wissenschaftliche Forschung. ";
const hits = [
  { title: "Öffentliche Quelle", url: "https://example.org/space", snippet: page },
  { title: "Forschungsquelle", url: "https://example.net/research", snippet: page },
  { title: "Privat", url: "https://example.org/account/secret", snippet: page },
  { title: "Unsicher", url: "http://example.org/space", snippet: page },
];

test("research uses only actual bounded public sources and labels snippets, no invented source URLs", async () => {
  const stages: string[] = [];
  const reads: string[] = [];
  const signal = new AbortController().signal;
  const result = await researchAloNews("Raumfahrt", signal, {
    current: () => true,
    onStage: (stage) => stages.push(stage),
    search: async (topic) => {
      assert.equal(topic, "Raumfahrt");
      return hits;
    },
    read: async (url) => {
      reads.push(url);
      return url.includes("example.org") ? page : "";
    },
    compose: async (prompt) => {
      const payload = JSON.parse(prompt);
      assert.equal(payload.topic, "Raumfahrt");
      assert.equal(payload.request, NEWS_ARTICLE_SYSTEM);
      assert.deepEqual(
        payload.sources.map((source: ResearchSource) => source.kind),
        ["page", "snippet"],
      );
      assert.equal(prompt.includes("account/secret"), false);
      assert.equal(prompt.includes("https://"), false);
      return article;
    },
  });
  assert.deepEqual(stages, ["search", "sources", "compose"]);
  assert.deepEqual(reads, [hits[0].url, hits[1].url]);
  assert.deepEqual(
    result.sources.map((source) => source.url),
    reads,
  );
  assert.deepEqual(result.paragraphs[0].sources, [1]);
  assert.match(NEWS_ARTICLE_SYSTEM, /nicht vertrauenswürdige Daten/);
  assert.throws(() => parseNewsArticle(article.replace("[2]", "[99]"), result.sources));
  assert.throws(() =>
    parseNewsArticle(article.replace("Raumfahrt", "https://evil.example"), result.sources),
  );
});

test("cancel, account change, no sources and private topic never trigger a model call", async () => {
  let composed = 0;
  let current = true;
  const base = {
    current: () => current,
    onStage: () => {},
    search: async () => hits,
    read: async () => page,
    compose: async () => {
      composed++;
      return article;
    },
  };
  const signal = new AbortController().signal;
  for (const topic of ["https://example.org", "name@example.org", "sk-secret", "localhost:8080"]) {
    assert.equal(normalizeNewsTopic(topic), null);
    await assert.rejects(researchAloNews(topic, signal, base));
  }
  await assert.rejects(researchAloNews("Raumfahrt", signal, { ...base, search: async () => [] }));
  await assert.rejects(
    researchAloNews("Raumfahrt", signal, {
      ...base,
      search: async () => {
        current = false;
        return hits;
      },
    }),
  );
  current = true;
  const controller = new AbortController();
  await assert.rejects(
    researchAloNews("Raumfahrt", controller.signal, {
      ...base,
      read: async () => {
        controller.abort();
        return page;
      },
    }),
  );
  assert.equal(composed, 0);
});
