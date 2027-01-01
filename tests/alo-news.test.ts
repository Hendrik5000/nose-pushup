import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ALO_CODE_NEWS,
  ALO_NEWS_ARCHIVE_AS_OF,
  codeNewsSource,
  filterAloNews,
  formatAloNewsDate,
  officialNews,
} from "../src/lib/alo-news";
import { parsePostfachItem } from "../src/lib/friends/postfach";

const releaseId = "00000000-0000-4000-8000-000000000022";
const raw = {
  id: "00000000-0000-4000-8000-000000000021",
  kind: "feature_release",
  from_user_id: null,
  ref_id: releaseId,
  created_at: "2027-01-01T00:02:00Z",
  payload: { title: "Testmeldung", body: "Eine offizielle Meldung." },
};
const release = parsePostfachItem(raw)!;
const privateItem = parsePostfachItem({
  ...raw,
  kind: "missed_call",
  from_user_id: "00000000-0000-4000-8000-000000000023",
  payload: { from_name: "Nicht anzeigen", call_kind: "audio" },
})!;
const authorized = { currentOwner: "a", sourceOwner: "a", confirmed: true };

test("news selects only valid official releases in a confirmed owner scope, without identifiers or read state", () => {
  const entries = officialNews(
    [
      privateItem,
      release,
      { ...release, id: "duplicate" },
      { ...release, refId: "00000000-0000-4000-8000-000000000024", fromUserId: "other" },
      {
        ...release,
        refId: "00000000-0000-4000-8000-000000000025",
        featureBody: "https://example.com",
      },
      { ...release, refId: "00000000-0000-4000-8000-000000000026", createdAt: "invalid" },
    ],
    authorized,
  );
  assert.deepEqual(entries, [
    {
      id: "announcement-0",
      source: "postfach",
      category: "announcement",
      title: "Testmeldung",
      summary: "Eine offizielle Meldung.",
      date: raw.created_at,
    },
  ]);
  assert.deepEqual(officialNews([release], { ...authorized, currentOwner: "b" }), []);
  assert.deepEqual(officialNews([release], { ...authorized, currentOwner: null }), []);
  assert.deepEqual(officialNews([release], { ...authorized, confirmed: false }), []);
  assert.equal(release.readAt, null);
});

test("curated code archive has unique public evidence, actual date order and local filters", () => {
  assert.equal(new Set(ALO_CODE_NEWS.map((item) => item.id)).size, ALO_CODE_NEWS.length);
  assert.ok(ALO_CODE_NEWS.length >= 8);
  assert.equal(ALO_CODE_NEWS[0].pr, 1042);
  for (const item of ALO_CODE_NEWS) {
    assert.match(item.commit, /^[a-f0-9]{40}$/);
    assert.equal(
      codeNewsSource(item.pr),
      `https://github.com/Hendrik5000/nose-pushup/pull/${item.pr}`,
    );
    assert.ok(Number.isFinite(Date.parse(item.date)));
  }
  assert.equal(ALO_NEWS_ARCHIVE_AS_OF, ALO_CODE_NEWS[0].date);
  assert.equal(formatAloNewsDate("2026-12-31T23:20:10Z"), "1. Januar 2027");
  assert.deepEqual(
    filterAloNews(ALO_CODE_NEWS, "event", "").map((entry) => entry.id),
    ["pr-1042", "pr-1041"],
  );
  assert.deepEqual(
    filterAloNews(ALO_CODE_NEWS, "feature", "FAVORITEN").map((entry) => entry.id),
    ["pr-1034"],
  );
  assert.deepEqual(filterAloNews(ALO_CODE_NEWS, "all", "keine-treffer"), []);
  assert.deepEqual(
    filterAloNews(ALO_CODE_NEWS, "all", "").map((item) => item.date),
    ALO_CODE_NEWS.map((item) => item.date),
  );
  assert.equal(
    filterAloNews([...ALO_CODE_NEWS, ...officialNews([release], authorized)], "all", "")[0].source,
    "postfach",
  );
});
