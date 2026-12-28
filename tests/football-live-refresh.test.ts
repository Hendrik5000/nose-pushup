import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import { footballMatchProgress } from "../src/lib/football";

test("footballMatchProgress never infers live play from a scheduled kickoff", () => {
  const kickOff = "2026-09-16T16:45:00Z";
  const atKickOff = new Date(kickOff).getTime();
  assert.equal(
    footballMatchProgress({ finished: true, kickOffUtc: kickOff }, atKickOff),
    "finished",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff }, atKickOff - 1),
    "scheduled",
  );
  assert.equal(footballMatchProgress({ finished: false, kickOffUtc: kickOff }, atKickOff), "open");
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff }, atKickOff + 60 * 60 * 1000),
    "open",
  );
  assert.equal(
    footballMatchProgress(
      { finished: false, kickOffUtc: kickOff, status: "2H" },
      atKickOff + 60 * 60 * 1000,
    ),
    "running",
  );
  assert.equal(
    footballMatchProgress(
      { finished: false, kickOffUtc: kickOff, status: "Unexpected" },
      atKickOff,
    ),
    "open",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff, status: "Postponed" }, atKickOff),
    "postponed",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff, status: "Cancelled" }, atKickOff),
    "cancelled",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff, status: "Suspended" }, atKickOff),
    "suspended",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: null }, atKickOff),
    "scheduled",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: "kein Datum" }, atKickOff),
    "scheduled",
  );
});

test("the sports pages refresh honestly and never claim live tracking", () => {
  const root = process.cwd();
  const read = (file: string) => readFileSync(resolve(root, "src/" + file), "utf8");
  const store = read("lib/sports-store.ts");
  assert.match(read("routes/football.tsx"), /Fußball-Daten aktualisieren/);
  assert.match(store, /SPORTS_REFRESH_INTERVAL_MS = 60_000/);
  // Auto-Refresh nur im sichtbaren Tab — kein Hintergrund-Polling.
  assert.match(store, /document\.visibilityState !== "visible"\) return;/);
  assert.match(store, /window\.clearInterval\(timer\)/);
  // Nur Wettbewerbe mit einem anstehenden oder offenen Spiel werden erneut abgefragt.
  assert.match(store, /entry\?\.value\.some\(\(match\) => needsSportsRefresh\(match\)\)/);
  for (const route of ["routes/sports.tsx", "routes/football.tsx", "routes/match.$matchId.tsx"]) {
    assert.match(read(route), /useSportsAutoRefresh\(/);
    assert.doesNotMatch(read(route), /Aus Ansetzungszeit abgeleitet|setInterval/);
  }
  // Der Status kommt aus der geprüften Ableitung, nicht aus einem Live-Claim.
  assert.match(read("lib/sports-days.ts"), /footballMatchProgress\(match/);
  assert.match(read("lib/sports-days.ts"), /Status nicht bestätigt/);
  assert.match(
    read("components/sports/SportsParts.tsx"),
    /als laufend gilt ein Spiel nur, wenn die Quelle es so meldet/,
  );
  assert.match(read("lib/football.ts"), /OpenLigaDB meldet kein Live-Tracking/);
});
