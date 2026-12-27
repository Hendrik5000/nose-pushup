import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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
  assert.match(source, /beforeLoad:\s*async\s*\(\{ search, context \}\)/);
  assert.match(source, /getAdminAreaAccess\(\)\.catch\(\(\) => false\)/);
  assert.match(source, /search\.game === "darts" && !canPlayDarts[\s\S]*?throw redirect/);
  assert.match(source, /dartsAdminAccountId: canPlayDarts \? context.user.id : null/);
  assert.match(source, /const dartsAllowed = canPlayDarts && dartsAdminAccountId === user.id/);
  assert.match(
    source,
    /const showDarts = dartsAllowed && matchesWorkspaceTool\(DARTS_TOOL, query\)/,
  );
  assert.match(
    source,
    /if \(game === "darts" && dartsAllowed\)\s*return <DartsMiniGame key=\{user\.id\} userId=\{user\.id\} \/>/,
  );
});

test("client-reported player wins use an admin-only XP claim and a code-only cooldown migration", () => {
  const component = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  const server = readFileSync(new URL("../src/lib/darts-xp.functions.ts", import.meta.url), "utf8");
  const migration = readFileSync(
    new URL("../supabase/migrations/20261227134700_darts_match_xp_claim.sql", import.meta.url),
    "utf8",
  );
  assert.match(component, /claimDartsMatchXp\(\)/);
  assert.match(component, /if \(playerWon\) void awardWinXp\(\)/);
  assert.match(component, /\+\{DARTS_XP_REWARD\} XP pro Sieg/);
  assert.match(component, /DARTS_XP_REWARD = 20/);
  assert.match(component, /nicht unabhängig, ob ein vom Client gemeldeter Sieg/);
  assert.match(component, /saveDartsProfile\(userId, updatedProfile\)/);
  assert.match(server, /\.middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(server, /context\.claims\.is_anonymous/);
  assert.match(server, /has_global_role/);
  assert.match(server, /claim_darts_match_xp/);
  assert.match(server, /xp_awarded === 20/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /has_global_role\('admin'\)/);
  assert.match(migration, /INTERVAL '24 hours'/);
  assert.match(migration, /profiles\.xp, 0\) \+ 20/);
  assert.match(
    migration,
    /REVOKE ALL ON FUNCTION[\s\S]*?GRANT EXECUTE ON FUNCTION[\s\S]*?TO authenticated/,
  );
  assert.equal(existsSync(new URL("../src/lib/darts-xp.functions.ts", import.meta.url)), true);
  assert.equal(
    existsSync(
      new URL("../supabase/migrations/20261227134700_darts_match_xp_claim.sql", import.meta.url),
    ),
    true,
  );
});

test("a complete player win updates the current account's local training profile", () => {
  const storage = new MemoryStorage();
  let match = createDartsMatch();
  match = scoreDartsVisit(match, "player", 180);
  match = scoreDartsVisit(match, "ai", 0);
  match = scoreDartsVisit(match, "player", 121);
  assert.equal(match.winner, "player");
  const a = finishDartsProfile(
    readDartsProfile("a", storage),
    averageDartsVisit(match.playerVisits),
    true,
  );
  assert.equal(saveDartsProfile("a", a, storage), true);
  assert.equal(readDartsProfile("a", storage).wins, 1);
  assert.equal(readDartsProfile("a", storage).matchesPlayed, 1);
  assert.deepEqual(readDartsProfile("b", storage), defaultDartsProfile());
  assert.deepEqual(Object.keys(readDartsProfile("a", storage)).sort(), [
    "aiSkill",
    "losses",
    "matchesPlayed",
    "wins",
  ]);
});

test("a complete AI win and unavailable storage keep personal results safe", () => {
  const first = scoreDartsVisit(createDartsMatch(), "player", 0);
  const a = scoreDartsVisit(first, "ai", 180);
  const b = scoreDartsVisit(a, "player", 0);
  const done = scoreDartsVisit(b, "ai", 121);
  assert.equal(done.winner, "ai");
  const profile = finishDartsProfile(
    defaultDartsProfile(),
    averageDartsVisit(done.playerVisits),
    false,
  );
  assert.equal(profile.losses, 1);
  assert.equal(profile.wins, 0);
  assert.equal(
    saveDartsProfile("a", profile, {
      setItem() {
        throw new Error("storage unavailable");
      },
    }),
    false,
  );
  assert.deepEqual(
    readDartsProfile("a", {
      getItem() {
        throw new Error("storage unavailable");
      },
    }),
    defaultDartsProfile(),
  );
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
