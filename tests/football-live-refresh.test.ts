import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import { FOOTBALL_RUNNING_WINDOW_MS, footballMatchProgress } from "../src/lib/football";

test("footballMatchProgress derives the running state honestly from the schedule", () => {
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
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: kickOff }, atKickOff),
    "running",
  );
  assert.equal(
    footballMatchProgress(
      { finished: false, kickOffUtc: kickOff },
      atKickOff + FOOTBALL_RUNNING_WINDOW_MS,
    ),
    "running",
  );
  assert.equal(
    footballMatchProgress(
      { finished: false, kickOffUtc: kickOff },
      atKickOff + FOOTBALL_RUNNING_WINDOW_MS + 1,
    ),
    "open",
  );
  // Keine Ansetzungszeit / unparsebar → ehrlich "scheduled", nie ein Live-Claim.
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: null }, atKickOff),
    "scheduled",
  );
  assert.equal(
    footballMatchProgress({ finished: false, kickOffUtc: "kein Datum" }, atKickOff),
    "scheduled",
  );
});

test("the football route wires refresh and honest running labels without live claims", () => {
  const root = process.cwd();
  const route = readFileSync(resolve(root, "src/routes/football.tsx"), "utf8");
  assert.match(route, /Fußball-Daten aktualisieren/);
  assert.match(route, /FOOTBALL_REFRESH_INTERVAL_MS = 60_000/);
  // Auto-Refresh nur im sichtbaren Tab — kein Hintergrund-Polling.
  assert.match(route, /visibilityState === "visible"/);
  assert.match(route, /refreshNonce/);
  // Status-Pill kommt aus der abgeleiteten Progress-Map, nicht aus einem Live-Claim.
  assert.match(route, /footballMatchProgress\(match\)/);
  assert.match(route, /Aus Ansetzungszeit abgeleitet/);
  assert.match(route, /kein Live-Tracking/);
  const lib = readFileSync(resolve(root, "src/lib/football.ts"), "utf8");
  assert.match(lib, /OpenLigaDB meldet kein Live-Tracking/);
});
