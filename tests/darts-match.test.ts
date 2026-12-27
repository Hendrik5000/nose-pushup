import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  averageDartsVisit,
  createDartsMatch,
  dartsProfileStorageKey,
  defaultDartsProfile,
  finishDartsProfile,
  readDartsProfile,
  sampleAiDarts,
  saveDartsProfile,
  scoreDartsVisit,
} from "../src/lib/darts-match";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

test("a valid visit reduces the score and passes the turn", () => {
  const first = scoreDartsVisit(createDartsMatch(), "player", 60);
  assert.equal(first.playerRemaining, 241);
  assert.equal(first.turn, "ai");
  assert.deepEqual(first.playerVisits, [60]);
  assert.equal(first.lastVisit?.bust, false);
});

test("a bust keeps the score and still passes the turn", () => {
  const nearFinish = { ...createDartsMatch(), playerRemaining: 40 };
  const busted = scoreDartsVisit(nearFinish, "player", 41);
  assert.equal(busted.playerRemaining, 40);
  assert.equal(busted.lastVisit?.bust, true);
  assert.equal(busted.turn, "ai");
  assert.deepEqual(busted.playerVisits, [0]);
});

test("exactly zero ends the match and no later turn is accepted", () => {
  const nearFinish = { ...createDartsMatch(), playerRemaining: 60 };
  const won = scoreDartsVisit(nearFinish, "player", 60);
  assert.equal(won.status, "finished");
  assert.equal(won.winner, "player");
  assert.throws(() => scoreDartsVisit(won, "ai", 20));
});

test("the match rejects invalid scores and out-of-turn visits", () => {
  const match = createDartsMatch();
  assert.throws(() => scoreDartsVisit(match, "ai", 20));
  assert.throws(() => scoreDartsVisit(match, "player", -1));
  assert.throws(() => scoreDartsVisit(match, "player", 181));
  assert.throws(() => scoreDartsVisit(match, "player", 2.5));
});

test("the adaptive AI emits three bounded dart values near its expected strength", () => {
  const darts = sampleAiDarts(48, () => 0.5);
  assert.deepEqual(darts, [16, 16, 16]);
  assert.ok(darts.every((value) => value >= 0 && value <= 60));
  assert.ok(sampleAiDarts(48, () => 0).reduce((sum, value) => sum + value, 0) <= 48);
});

test("AI skill follows player performance and remains within its bounds", () => {
  const profile = { ...defaultDartsProfile(), aiSkill: 40 };
  const afterWin = finishDartsProfile(profile, 50, true);
  const afterLoss = finishDartsProfile(profile, 50, false);
  assert.ok(afterWin.aiSkill > profile.aiSkill);
  assert.ok(afterLoss.aiSkill < profile.aiSkill);
  assert.equal(afterWin.wins, 1);
  assert.equal(afterLoss.losses, 1);
  assert.ok(finishDartsProfile(profile, 180, true).aiSkill <= 78);
  assert.ok(finishDartsProfile(profile, 0, false).aiSkill >= 12);
});

test("device-local profiles validate and remain isolated per Alo account", () => {
  const storage = new MemoryStorage();
  const userAProfile = { aiSkill: 44, matchesPlayed: 2, wins: 1, losses: 1 };
  assert.equal(saveDartsProfile("user-a", userAProfile, storage), true);
  assert.deepEqual(readDartsProfile("user-a", storage), userAProfile);
  assert.deepEqual(readDartsProfile("user-b", storage), defaultDartsProfile());
  storage.setItem(dartsProfileStorageKey("broken"), "not-json");
  assert.deepEqual(readDartsProfile("broken", storage), defaultDartsProfile());
  storage.setItem(
    dartsProfileStorageKey("legacy"),
    JSON.stringify({ ...userAProfile, lastXpAwardDay: "2026-12-27" }),
  );
  assert.deepEqual(readDartsProfile("legacy", storage), userAProfile);
});

test("visit average is stable for empty and populated match history", () => {
  assert.equal(averageDartsVisit([]), 0);
  assert.equal(averageDartsVisit([30, 60, 90]), 60);
});

test("the Dart game is visible only to admins and direct game URLs fail closed", () => {
  const source = readFileSync(
    new URL("../src/routes/_authenticated/tools.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /beforeLoad:\s*async\s*\(\{ search \}\)/);
  assert.match(source, /getAdminAreaAccess\(\)\.catch\(\(\) => false\)/);
  assert.match(source, /search\.game === "darts" && !canPlayDarts[\s\S]*?throw redirect/);
  assert.match(
    source,
    /const showDarts = canPlayDarts && matchesWorkspaceTool\(DARTS_TOOL, query\)/,
  );
  assert.match(source, /if \(game === "darts"\) return <DartsMiniGame userId=\{user\.id\} \/>/);
});

test("win XP uses an admin-checked server call with no client-supplied user or reward", () => {
  const server = readFileSync(new URL("../src/lib/darts-xp.functions.ts", import.meta.url), "utf8");
  const component = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  assert.match(server, /requireSupabaseAuth/);
  assert.match(server, /has_global_role/);
  assert.match(server, /claim_darts_match_xp/);
  assert.match(server, /xpAwarded: 20/);
  assert.match(component, /if \(playerWon\)\s*\{\s*void awardWinXp\(\);/);
  assert.doesNotMatch(component, /\.from\("profiles"\)\.update\(\{\s*xp/);
});

test("the prepared migration fixes XP, admin identity, RLS and an atomic 24-hour cooldown", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261227134700_darts_match_xp_claim.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /user_id uuid PRIMARY KEY REFERENCES auth\.users\(id\) ON DELETE CASCADE/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.darts_xp_claims FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.claim_darts_match_xp\(\)/);
  assert.match(sql, /_user_id uuid := auth\.uid\(\)/);
  assert.match(sql, /public\.has_global_role\('admin'\)/);
  assert.match(sql, /ON CONFLICT \(user_id\) DO UPDATE[\s\S]*?INTERVAL '24 hours'/);
  assert.match(sql, /COALESCE\(profiles\.xp, 0\) \+ 20/);
  assert.match(sql, /public\.calc_level\(COALESCE\(profiles\.xp, 0\) \+ 20\)/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.claim_darts_match_xp\(\) TO authenticated/);
  assert.doesNotMatch(sql, /p_user_id|p_xp|service_role/);
});

test("score input exposes validation errors and result announcements are atomic", () => {
  const source = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /scoreInputRef\.current\?\.focus\(\)/);
  assert.match(source, /aria-invalid=\{Boolean\(entryError\)\}/);
  assert.match(source, /role="status"\s+aria-live="polite"\s+aria-atomic="true"/);
});
