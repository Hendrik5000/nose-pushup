import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  contextToSystemBlock,
  describeContext,
  type AppContextPack,
} from "../src/lib/mira-context-presentation.ts";

const fixture: AppContextPack = {
  trainingIncluded: false,
  roomsIncluded: false,
  profile: {
    display_name: "PRIVATE_TRAINING",
    birth_year: 1991,
    personal_bests: "UNUSED_FIELD",
  },
  weekReps: 50,
  weeklyWorkoutCount: 1,
  dailyStatsDays: 2,
  recentWorkouts: [{ exercise_id: "pushup", count: 50, created_at: "2026-12-24T11:00:00Z" }],
  health: [{ day: "2026-12-23", steps: 4200, sleep_min: 420, active_kcal: null }],
  chatRooms: [{ name: "PRIVATE_ROOM" }],
  recentChat: [{ room: "PRIVATE_ROOM", content: "PRIVATE_TEXT", created_at: "2026-12-23" }],
};

test("no-grant presentation does not expose even populated ungranted data", () => {
  for (const output of [contextToSystemBlock(fixture), describeContext(fixture)]) {
    assert.match(output, /Training und Gesundheit: nicht/);
    assert.match(output, /Nexus-Räume: nicht/);
    assert.doesNotMatch(
      output,
      /PRIVATE_|UNUSED_FIELD|4200|1991|Datenabdeckung: 0|DATENABDECKUNG:/,
    );
  }
});

test("training context alone preserves relevant values, never echoes room data or unused fields", () => {
  const value = { ...fixture, trainingIncluded: true };
  const remote = contextToSystemBlock(value);
  assert.match(remote, /PRIVATE_TRAINING/);
  assert.match(remote, /4200 Schritte/);
  assert.match(remote, /50/);
  assert.doesNotMatch(remote, /PRIVATE_ROOM|PRIVATE_TEXT|UNUSED_FIELD|1991/);
  assert.match(describeContext(value), /Alter aus Geburtsjahr/);
  assert.doesNotMatch(describeContext(value), /personal_bests|Nexus: 1/);
});

test("Nexus alone reports actual selected-room context, not fabricated training zero", () => {
  const value = { ...fixture, roomsIncluded: true };
  assert.match(contextToSystemBlock(value), /PRIVATE_ROOM.*\n[\s\S]*PRIVATE_TEXT/);
  assert.doesNotMatch(contextToSystemBlock(value), /PRIVATE_TRAINING|4200|DATENABDECKUNG:/);
  assert.match(
    describeContext(value),
    /1 zugängliche ausgewählte Räume und 1 geladene Nachrichten/,
  );
  assert.doesNotMatch(describeContext(value), /eigene Nachrichten|Trainings \(/);
});

test("granted but empty context is distinct from ungranted context", () => {
  const value = { ...fixture, roomsIncluded: true, chatRooms: [], recentChat: [] };
  assert.match(contextToSystemBlock(value), /keine zugänglichen ausgewählten Räume geladen/);
  assert.match(contextToSystemBlock(value), /keine Nachrichten im geladenen Zeitraum/);
  assert.doesNotMatch(
    contextToSystemBlock(value),
    /Nexus-Räume: nicht für diese Anfrage freigegeben/,
  );
});

test("loader queries the existing grant branches and no unused best-values field or room description", () => {
  const loader = readFileSync(new URL("../src/lib/ai-context.ts", import.meta.url), "utf8");
  assert.doesNotMatch(loader, /personal_bests|description: room.description/);
  assert.match(loader, /grants.training\s+\? await buildTrainingContext/);
  assert.match(loader, /if \(grants.rooms.length\)/);
  assert.match(loader, /grants.rooms.includes\(room.id\)/);
});
