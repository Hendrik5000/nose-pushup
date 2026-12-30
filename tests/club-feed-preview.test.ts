import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  createClubPostPreview,
  filterClubPosts,
  searchClubPosts,
  matchesClubPostPreview,
} from "../src/lib/club-feed-preview";

const account = { userId: "a", generation: 1 };
const club = { id: "club-a", name: "Team A" };

test("preview is exact, private to account and captures the actual club target", () => {
  const preview = createClubPostPreview(account, club, "  Training fertig!  ")!;
  assert.equal(preview.body, "Training fertig!");
  assert.equal(preview.clubName, "Team A");
  assert.equal(preview.clubId, club.id);
  assert.equal(createClubPostPreview({ userId: null, generation: 1 }, club, "Hallo"), null);
  assert.equal(createClubPostPreview(account, club, "   "), null);
  assert.equal(createClubPostPreview(account, club, "x".repeat(300))!.body.length, 280);
});

test("preview cannot be reused after editing, account generation or club switch", () => {
  const preview = createClubPostPreview(account, club, "Hallo")!;
  assert.ok(matchesClubPostPreview(preview, account, club, "Hallo"));
  assert.equal(matchesClubPostPreview(preview, account, club, "Anders"), false);
  assert.equal(
    matchesClubPostPreview(preview, { ...account, generation: 2 }, club, "Hallo"),
    false,
  );
  assert.equal(matchesClubPostPreview(preview, { ...account, userId: "b" }, club, "Hallo"), false);
  assert.equal(
    matchesClubPostPreview(preview, account, { id: "club-b", name: club.name }, "Hallo"),
    false,
  );
  assert.equal(matchesClubPostPreview(preview, account, { ...club, name: "Neu" }, "Hallo"), false);
});

test("own post filter preserves order and never includes other members' posts", () => {
  const posts = [
    { user_id: "b", id: 1 },
    { user_id: "a", id: 2 },
    { user_id: "a", id: 3 },
  ];
  assert.deepEqual(
    filterClubPosts(posts, "a", true).map((p) => p.id),
    [2, 3],
  );
  assert.deepEqual(filterClubPosts(posts, null, true), []);
  assert.deepEqual(filterClubPosts(posts, "a", false), posts);
  assert.equal(posts.length, 3);
});

test("form opens preview only; explicit publish sends captured target and retains draft on failure", () => {
  const page = readFileSync("src/routes/_authenticated/clubs.tsx", "utf8");
  const postBlock = page.slice(
    page.indexOf("const handlePost ="),
    page.indexOf("const removePost ="),
  );
  const feed = readFileSync("src/components/clubs/ClubFeed.tsx", "utf8");
  // The form only leads to the preview; the one button that sends stands in that preview.
  assert.match(feed, /event.preventDefault\(\);\s*onPrepare\(\)/);
  assert.equal((feed.match(/onClick=\{onPublish\}/g) ?? []).length, 1);
  assert.match(feed, /aria-label="Beitragsvorschau"[\s\S]*onClick=\{onPublish\}[\s\S]*<form/);
  assert.match(page, /onPrepare=\{preparePost\}/);
  assert.match(page, /onPublish=\{\(\) => void handlePost\(\)\}/);
  assert.match(postBlock, /matchesClubPostPreview/);
  assert.match(postBlock, /postAttempt.current/);
  assert.match(postBlock, /club_id: postPreview.clubId/);
  assert.match(postBlock, /body: postPreview.body/);
  const catchBlock = postBlock.slice(postBlock.indexOf("catch"), postBlock.indexOf("finally"));
  assert.doesNotMatch(catchBlock, /setMessage\(|setPostPreview\(/);
});

test("local search finds words regardless of order, capitalization and accents", () => {
  const posts = [
    { id: 1, body: "Morgen Fußball im Grünen" },
    { id: 2, body: "Morgen Training" },
    { id: 3, body: "Fußball heute" },
  ];
  assert.deepEqual(
    searchClubPosts(posts, "grunen MORGEN").map((post) => post.id),
    [1],
  );
  assert.deepEqual(searchClubPosts(posts, "   "), posts);
  assert.deepEqual(searchClubPosts(posts, "nicht vorhanden"), []);
});

test("membership changes clear previous club data, search and drafts before the new fetch", () => {
  const page = readFileSync("src/routes/_authenticated/clubs.tsx", "utf8");
  const block = page.slice(
    page.indexOf("if (clubTarget.current?.id !== clubId)"),
    page.indexOf("if (!clubId)"),
  );
  for (const reset of [
    "setClub(null)",
    "setPosts([])",
    "setMembers([])",
    'setPostSearch("")',
    "setPostPreview(null)",
  ]) {
    assert.ok(block.includes(reset), reset);
  }
  assert.match(
    page,
    /searchClubPosts\(filterClubPosts\(posts, userId, ownPostsOnly\), postSearch\)/,
  );
});
