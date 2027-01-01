import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  averageDartsVisit,
  createDartsMatch,
  dartsProfileStorageKey,
  defaultDartsProfile,
  finishDartsProfile,
  isValidDartsVisitScore,
  possibleDartsFinish,
  readDartsProfile,
  sampleAiDarts,
  saveDartsProfile,
  scoreDartsVisit,
} from "../src/lib/darts-match";
import {
  applyDartsThrowAngle,
  getDartsThrowAngleDegrees,
  isValidDartScore,
  mapDartsPointerToBoard,
  scoreDartAt,
} from "../src/lib/darts-board";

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
    /const showDarts = !editingFavorites && dartsAllowed && matchesWorkspaceTool\(DARTS_TOOL, query\)/,
  );
  assert.match(
    source,
    /if \(game === "darts" && dartsAllowed\)\s*return <DartsMiniGame key=\{user\.id\} userId=\{user\.id\} \/>/,
  );
});

test("a player win requests the admin-protected 20 XP claim while the migration stays local", () => {
  const component = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  const server = readFileSync(new URL("../src/lib/darts-xp.functions.ts", import.meta.url), "utf8");
  assert.match(component, /claimDartsMatchXp/);
  assert.match(component, /if \(playerWon\)[\s\S]*?claimDartsXp\(\)/);
  assert.match(component, /maximal|höchstens alle 24 Stunden/);
  assert.match(component, /saveDartsProfile\(userId, updatedProfile\)/);
  assert.match(server, /\.middleware\(\[requireSupabaseAuth\]\)/);
  assert.match(server, /context\.supabase\.rpc\([\s\S]*?claim_darts_match_xp/);
  assert.match(server, /PGRST202/);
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

test("the player manually aims and releases each dart, with a keyboard value as an alternative", () => {
  const source = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  const stage = readFileSync(
    new URL("../src/components/DartsThrowStage.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(source.includes("<DartsThrowStage throws={pendingDarts}"));
  assert.ok(source.includes("Einzelwert per Tastatur"));
  assert.ok(source.includes("Wurf {pendingDarts.length + 1} von 3"));
  assert.match(stage, /setPointerCapture\(event\.pointerId\)/);
  assert.match(stage, /onPointerUp=\{\(event\) => finishPointer\(event, true\)\}/);
  assert.match(stage, /perspective/);
  assert.match(stage, /const point = applyDartsThrowAngle\(rawPoint, angle\)/);
  assert.doesNotMatch(stage, /style=\{\{ transform: "rotateX\(13deg\)"/);
  assert.match(stage, /transform: "translateZ\(16px\)"/);
});

test("online player duels use individually adjustable distance throws", () => {
  const duel = readFileSync(
    new URL("../src/components/DartsOnlineDuel.tsx", import.meta.url),
    "utf8",
  );
  const stage = readFileSync(
    new URL("../src/components/DartsDistanceStage.tsx", import.meta.url),
    "utf8",
  );

  assert.match(duel, /import \{ DartsDistanceStage \} from "@\/components\/DartsDistanceStage"/);
  assert.match(duel, /<DartsDistanceStage throws=\{pendingDarts\} onThrow=\{recordDart\} \/>/);
  assert.doesNotMatch(duel, /DartsThrowStage/);
  assert.match(stage, /axis === "x" \? "Seitlich" : "Höhe"/);
  assert.match(stage, /Wurfkraft/);
  assert.match(stage, /setAim\(start\)/);
});

test("manual pointer aim projects to real scoring coordinates and rejects invalid board sizes", () => {
  const viewport = { left: 20, top: 40, width: 300, height: 300 };
  assert.deepEqual(mapDartsPointerToBoard(170, 190, viewport), { x: 0, y: 0 });
  const tripleTwenty = mapDartsPointerToBoard(170, 40 + 69, viewport);
  assert.ok(tripleTwenty);
  assert.equal(scoreDartAt(tripleTwenty.x, tripleTwenty.y).score, 60);
  assert.equal(mapDartsPointerToBoard(20, 40, { ...viewport, width: 0 }), null);
});

test("manual dart direction angle changes with left and right aim", () => {
  const origin = { x: 150, y: 400 };
  assert.equal(getDartsThrowAngleDegrees(origin, { x: 150, y: 100 }), 0);
  assert.ok(getDartsThrowAngleDegrees(origin, { x: 250, y: 100 }) > 0);
  assert.ok(getDartsThrowAngleDegrees(origin, { x: 50, y: 100 }) < 0);
});

test("throw angle changes the projected landing point and can change the scored sector", () => {
  const sectorAngle = (8 * Math.PI) / 180;
  const aimPoint = { x: Math.sin(sectorAngle) * 0.6, y: -Math.cos(sectorAngle) * 0.6 };
  const straightHit = scoreDartAt(aimPoint.x, aimPoint.y);
  const angledPoint = applyDartsThrowAngle(aimPoint, 35);
  const angledHit = scoreDartAt(angledPoint.x, angledPoint.y);

  assert.equal(straightHit.segment, 20);
  assert.equal(angledHit.segment, 1);
  assert.ok(angledPoint.x > aimPoint.x);
  assert.ok(applyDartsThrowAngle(aimPoint, -35).x < aimPoint.x);
});

test("real darts allow only reachable totals and consistent individual throws", () => {
  assert.equal(isValidDartsVisitScore(180), true);
  assert.equal(isValidDartsVisitScore(179), false);
  assert.equal(isValidDartsVisitScore(178), false);
  assert.equal(isValidDartsVisitScore(170), true);
  assert.throws(() => scoreDartsVisit(createDartsMatch(), "player", 179));
  assert.throws(() => scoreDartsVisit(createDartsMatch(), "player", 59, [59, 0, 0]));
  assert.throws(() => scoreDartsVisit(createDartsMatch(), "player", 60, [20, 20, 19]));
});

test("the board maps standard angles to the correct clockwise dart sectors", () => {
  assert.equal(scoreDartAt(0, -0.5).segment, 20);
  const oneAngle = (18 * Math.PI) / 180;
  assert.equal(scoreDartAt(Math.sin(oneAngle) * 0.5, -Math.cos(oneAngle) * 0.5).segment, 1);
  const sixAngle = (90 * Math.PI) / 180;
  assert.equal(scoreDartAt(Math.sin(sixAngle) * 0.5, -Math.cos(sixAngle) * 0.5).segment, 6);
});

test("the board applies single, double, triple, outer-bull and bull values", () => {
  assert.deepEqual(
    [scoreDartAt(0, -0.4), scoreDartAt(0, -0.98), scoreDartAt(0, -0.6)].map((hit) => hit.score),
    [20, 40, 60],
  );
  assert.equal(scoreDartAt(0, 0).area, "bull");
  assert.equal(scoreDartAt(0, 0).score, 50);
  assert.equal(scoreDartAt(0, -0.07).area, "outer-bull");
  assert.equal(scoreDartAt(0, -0.07).score, 25);
  assert.equal(scoreDartAt(0, -99 / 170).area, "triple");
  assert.equal(scoreDartAt(0, -107 / 170).area, "triple");
  assert.equal(scoreDartAt(0, -162 / 170).area, "double");
});

test("the board treats outside hits as misses and validates keyboard single-dart values", () => {
  assert.equal(scoreDartAt(1.01, 0).area, "miss");
  assert.equal(scoreDartAt(Number.NaN, 0).score, 0);
  assert.equal(isValidDartScore(0), true);
  assert.equal(isValidDartScore(25), true);
  assert.equal(isValidDartScore(50), true);
  assert.equal(isValidDartScore(60), true);
  assert.equal(isValidDartScore(59), false);
});

test("the simulated AI never throws an impossible individual dart score", () => {
  const legal = new Set([
    0,
    25,
    50,
    ...Array.from({ length: 20 }, (_, i) => i + 1).flatMap((n) => [n, 2 * n, 3 * n]),
  ]);
  for (let skill = 12; skill <= 78; skill++)
    for (let step = 0; step <= 20; step++) {
      const darts = sampleAiDarts(skill, () => step / 20);
      assert.ok(darts.every((n) => legal.has(n)));
      assert.ok(isValidDartsVisitScore(darts.reduce((a, b) => a + b, 0)));
    }
});

test("straight-out finish suggestions use one to three real nonzero scores and exactly the target", () => {
  assert.deepEqual(possibleDartsFinish(50), [50]);
  assert.deepEqual(possibleDartsFinish(120), [60, 60]);
  assert.deepEqual(possibleDartsFinish(180), [60, 60, 60]);
  assert.equal(possibleDartsFinish(179), null);
  assert.equal(possibleDartsFinish(301), null);
  for (let n = 1; n <= 180; n++) {
    const finish = possibleDartsFinish(n);
    if (isValidDartsVisitScore(n)) {
      assert.ok(finish && finish.length <= 3 && finish.every((v) => v > 0));
      assert.equal(
        finish.reduce((a, b) => a + b, 0),
        n,
      );
      assert.ok(isValidDartsVisitScore(n));
    } else assert.equal(finish, null);
  }
});

test("darts pause and online mode guard AI and input before discarding a round", () => {
  const component = readFileSync(
    new URL("../src/components/DartsMiniGame.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    component,
    /if \(onlineMode \|\| paused \|\| match\.status !== "playing" \|\| match\.turn !== "ai"\) return/,
  );
  assert.match(component, /if \(onlineMode \|\| pausedRef\.current \|\| match\.status/);
  assert.match(component, /if \(pausedRef\.current \|\| epoch !== roundEpoch\.current\) return/);
  assert.match(
    component,
    /if \(match\.status === "playing" && \(!pausedRef\.current \|\| !confirmRestart\)\) return/,
  );
  assert.match(component, /dialog\.showModal\(\)/);
  assert.match(component, /value=\{DARTS_START_SCORE - remaining\}/);
});
