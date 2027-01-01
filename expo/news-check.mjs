import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALO_CODE_NEWS,
  ALO_NEWS_ARCHIVE_AS_OF,
  codeNewsSource,
  filterAloNews,
  formatAloNewsDate,
  officialNativeNews,
  readNativeOfficialNews,
} from "./news-data.ts";

const OWNER = "8d052068-4412-4c59-a10b-6dca5acba412";
const OTHER = "8d052068-4412-4c59-a10b-6dca5acba413";
const REF = "8d052068-4412-4c59-a10b-6dca5acba414";
const row = {
  user_id: OWNER,
  id: OWNER,
  kind: "feature_release",
  from_user_id: null,
  ref_id: REF,
  payload: {
    title: "Testmeldung",
    body: "Neue Funktion",
    from_name: "Privat",
    secret: "hidden",
  },
  created_at: "2027-01-01T00:02:00Z",
};

assert.equal(ALO_CODE_NEWS.length, 7);
assert.equal(ALO_NEWS_ARCHIVE_AS_OF, ALO_CODE_NEWS[0].date);
assert.equal(codeNewsSource(1042), "https://github.com/Hendrik5000/nose-pushup/pull/1042");
assert.equal(filterAloNews(ALO_CODE_NEWS, "event", "ostern")[0].pr, 1042);
assert.equal(filterAloNews(ALO_CODE_NEWS, "all", "werkzeug favoriten").length, 1);
assert.match(formatAloNewsDate("2026-12-31T23:20:10Z"), /1\. Januar 2027/);
assert.equal(formatAloNewsDate("bad"), "Datum unbekannt");

const entries = officialNativeNews(
  [
    row,
    row,
    { ...row, user_id: OTHER },
    { ...row, kind: "friend_request" },
    { ...row, from_user_id: OTHER },
    { ...row, from_user_id: "invalid" },
    {
      ...row,
      ref_id: OTHER,
      payload: { title: "Fake", body: "https://example.com" },
    },
    { ...row, ref_id: OTHER, created_at: "bad" },
  ],
  OWNER,
);
assert.deepEqual(entries, [
  {
    id: "announcement-0",
    source: "postfach",
    category: "announcement",
    title: "Testmeldung",
    summary: "Neue Funktion",
    date: "2027-01-01T00:02:00Z",
  },
]);
assert.equal(officialNativeNews([row], OTHER).length, 0);
assert.equal(officialNativeNews([row], "").length, 0);

let calls = 0,
  owner = OWNER,
  active = true;
const gateway = {
  session: async () => ({ user: { id: owner, is_anonymous: false } }),
  list: async (id) => {
    calls++;
    assert.equal(id, OWNER);
    return [row];
  },
};
assert.deepEqual(await readNativeOfficialNews(gateway, OWNER, () => active), entries);
owner = OTHER;
assert.equal(await readNativeOfficialNews(gateway, OWNER, () => active), null);
assert.equal(calls, 1);

owner = OWNER;
assert.equal(
  await readNativeOfficialNews(
    {
      ...gateway,
      session: async () => ({ user: { id: OWNER, is_anonymous: true } }),
    },
    OWNER,
    () => active,
  ),
  null,
);
assert.equal(calls, 1);
assert.equal(
  await readNativeOfficialNews(
    {
      ...gateway,
      list: async () => {
        owner = OTHER;
        return [row];
      },
    },
    OWNER,
    () => active,
  ),
  null,
);
owner = OWNER;
assert.equal(
  await readNativeOfficialNews(
    {
      ...gateway,
      list: async () => {
        active = false;
        return [row];
      },
    },
    OWNER,
    () => active,
  ),
  null,
);
assert.equal(await readNativeOfficialNews(gateway, OWNER, () => active), null);
assert.equal(calls, 1);

// Drift guard: exact archive data must remain the same as the verified web source.
const archive = (source) =>
  (
    source
      .slice(
        source.indexOf("export const ALO_CODE_NEWS"),
        source.indexOf("export const ALO_NEWS_ARCHIVE_AS_OF"),
      )
      .match(/^  \{[\s\S]*?^  \},$/gm) ?? []
  )
    .filter((entry) => !/\b(?:neonhain|city-drive)\b/i.test(entry))
    .map((entry) => entry.match(/"(?:\\.|[^"\\])*"|[^\s]/g));
assert.deepEqual(
  archive(readFileSync(new URL("./news-archive.ts", import.meta.url), "utf8")),
  archive(readFileSync(new URL("../src/lib/alo-news.ts", import.meta.url), "utf8")),
);
console.log(
  "Native News archive, filters, dates, session checks and official privacy fixtures passed",
);
