import assert from "node:assert/strict";
import test from "node:test";
import { answerGta6Question, buildGta6Snapshot } from "../src/lib/gta6-assistant";
import { GTA6_VEHICLE_CLASSES, parseGta6Amount } from "../src/lib/gta6-catalog";
import {
  GTA6_GOAL_COUNT,
  GTA6_GOAL_GROUPS,
  GTA6_GOALS,
  GTA6_GUIDE_SOURCES,
} from "../src/lib/gta6-completion";
import {
  createGta6Guide,
  currentGta6Chapter,
  gta6GoalsDone,
  gta6GoalValue,
  gta6StoryDone,
  gta6StoryWarnings,
  gta6TrophiesDone,
  gta6TrophyState,
  isGta6MissionVisible,
  nearlyDoneGta6Goals,
  nextGta6Mission,
  normalizeGta6Guide,
  setGta6Goal,
  setGta6Spoilers,
  setGta6StoryPosition,
  toggleGta6SpottedVehicle,
  toggleGta6StoryMission,
  toggleGta6Trophy,
} from "../src/lib/gta6-guide";
import { parseGta6Import } from "../src/lib/gta6-import";
import { GTA6_REGIONS, gta6RegionOf } from "../src/lib/gta6-places";
import { createGta6Progress, normalizeGta6Progress } from "../src/lib/gta6-progress";
import {
  GTA6_CHAPTERS,
  GTA6_MISSABLES,
  GTA6_NO_RETURN,
  GTA6_STORY,
  GTA6_STORY_TOTAL,
  gta6ChapterMissions,
} from "../src/lib/gta6-story";
import { GTA6_TROPHIES } from "../src/lib/gta6-trophies";
import {
  GTA6_VEHICLE_GROUPS,
  GTA6_VEHICLE_MODELS,
  gta6VehicleClassOf,
  searchGta6Vehicles,
} from "../src/lib/gta6-vehicles";

const goal = (id: string) => GTA6_GOALS.find((entry) => entry.id === id)!;

test("the lists have the sizes the game counts and every reference exists", () => {
  assert.deepEqual(
    GTA6_CHAPTERS.map(({ number }) => gta6ChapterMissions(number).length),
    [22, 11, 26, 26, 7],
  );
  assert.equal(GTA6_STORY_TOTAL, 92);
  assert.equal(GTA6_GOAL_COUNT, 35);
  assert.equal(GTA6_VEHICLE_MODELS.length, 230);
  const grade = (name: string) => GTA6_TROPHIES.filter((trophy) => trophy.grade === name).length;
  assert.deepEqual(["Platin", "Gold", "Silber", "Bronze"].map(grade), [1, 2, 6, 46]);
  assert.equal(
    GTA6_TROPHIES.reduce((sum, { points }) => sum + points, 0),
    1000,
  );

  const missions = new Set(GTA6_STORY.map(({ id }) => id));
  const everything = [...GTA6_STORY, ...GTA6_MISSABLES, ...GTA6_GOALS].map(({ id }) => id);
  assert.equal(new Set(everything).size, everything.length);
  assert.equal(new Set(GTA6_TROPHIES.map(({ id }) => id)).size, GTA6_TROPHIES.length);
  assert.equal(new Set(GTA6_VEHICLE_MODELS).size, GTA6_VEHICLE_MODELS.length);
  assert.ok(Object.keys(GTA6_NO_RETURN).every((id) => missions.has(id)));
  for (const { mission, goal: counted } of GTA6_TROPHIES) {
    if (mission) assert.ok(missions.has(mission), mission);
    if (counted) assert.ok(goal(counted[0]), counted[0]);
  }
  for (const entry of GTA6_GOALS) {
    assert.ok(GTA6_GOAL_GROUPS.includes(entry.group), entry.id);
    assert.ok(entry.target > 0 && (entry.total ?? entry.target) >= entry.target, entry.id);
  }
  assert.ok(GTA6_VEHICLE_GROUPS.every((one) => GTA6_VEHICLE_CLASSES.includes(one.className)));
  assert.ok(GTA6_GUIDE_SOURCES.every(({ url }) => url.startsWith("https://")));
});

test("the next mission, its chapter and the percentage follow what is ticked off", () => {
  const progress = createGta6Progress();
  assert.equal(nextGta6Mission(progress), GTA6_STORY[0]);
  setGta6StoryPosition(progress, GTA6_STORY[40].id);
  assert.equal(gta6StoryDone(progress), 40);
  assert.equal(progress.storyPercent, 43);
  assert.equal(nextGta6Mission(progress), GTA6_STORY[40]);
  assert.equal(currentGta6Chapter(progress).number, 3);
  // Missions of one chapter are open side by side, so any of them can be ticked off first.
  toggleGta6StoryMission(progress, GTA6_STORY[42].id);
  assert.equal(nextGta6Mission(progress), GTA6_STORY[40]);
  setGta6StoryPosition(progress, GTA6_STORY[3].id);
  assert.equal(gta6StoryDone(progress), 3);
  const before = structuredClone(progress);
  toggleGta6StoryMission(progress, "unknown");
  setGta6StoryPosition(progress, "unknown");
  assert.deepEqual(progress, before);
  for (const { id } of GTA6_STORY.slice(3)) toggleGta6StoryMission(progress, id);
  assert.equal(progress.storyPercent, 100);
  assert.equal(nextGta6Mission(progress), null);
  assert.equal(currentGta6Chapter(progress).number, 5);
});

test("names further ahead stay covered, also in the hints and in Mira's answer", () => {
  const progress = createGta6Progress();
  const visible = () => GTA6_STORY.filter((mission) => isGta6MissionVisible(progress, mission));
  assert.deepEqual(visible(), GTA6_STORY.slice(0, 2));
  const position = GTA6_STORY.findIndex(({ id }) => GTA6_NO_RETURN[id]);
  setGta6StoryPosition(progress, GTA6_STORY[position - 2].id);
  assert.ok(!gta6StoryWarnings(progress).some(({ title }) => title.startsWith("Kein Zurück")));
  toggleGta6StoryMission(progress, GTA6_STORY[position - 2].id);
  assert.ok(gta6StoryWarnings(progress).some(({ title }) => title.startsWith("Kein Zurück")));
  const covered = GTA6_STORY.filter((mission) => !isGta6MissionVisible(progress, mission));
  const said = [
    answerGta6Question(progress, "Welche Mission kommt als nächste?").answer,
    answerGta6Question(progress, "Was kann ich verpassen?").answer,
    buildGta6Snapshot(progress),
  ].join("\n");
  assert.ok(said.includes(GTA6_STORY[position - 1].title));
  for (const { title } of covered) assert.ok(!said.includes(`: ${title} (`), title);
  setGta6Spoilers(progress, true);
  assert.equal(visible().length, GTA6_STORY_TOTAL);
});

test("counters stay within the game's numbers and seen vehicles count along", () => {
  const progress = createGta6Progress();
  const some = GTA6_GOALS.find((entry) => !entry.money && entry.id !== "vehicles")!;
  setGta6Goal(progress, some.id, 1e6);
  assert.equal(gta6GoalValue(progress, some), some.total ?? some.target);
  assert.equal(gta6GoalsDone(progress), 1);
  setGta6Goal(progress, some.id, -5);
  assert.deepEqual(progress.guide.counts, {});
  setGta6Goal(progress, some.id, some.target - 1);
  assert.equal(nearlyDoneGta6Goals(progress)[0]?.goal ?? some, some);
  toggleGta6SpottedVehicle(progress, GTA6_VEHICLE_MODELS[0]);
  assert.equal(gta6GoalValue(progress, goal("vehicles")), 1);
  setGta6Goal(progress, "vehicles", 120);
  assert.equal(gta6GoalValue(progress, goal("vehicles")), 120);
  toggleGta6SpottedVehicle(progress, "DeLorean");
  assert.equal(progress.guide.vehicles.length, 1);
});

test("a trophy that follows from the story or a counter is recognised", () => {
  const progress = createGta6Progress();
  const byStory = GTA6_TROPHIES.find((trophy) => trophy.mission)!;
  const byGoal = GTA6_TROPHIES.find((trophy) => trophy.goal)!;
  const byHand = GTA6_TROPHIES.find((trophy) => !trophy.goal && !trophy.mission)!;
  toggleGta6StoryMission(progress, byStory.mission!);
  setGta6Goal(progress, byGoal.goal![0], byGoal.goal![1]);
  toggleGta6Trophy(progress, byHand.id);
  assert.equal(gta6TrophyState(progress, byStory), "derived");
  assert.equal(gta6TrophyState(progress, byGoal), "derived");
  assert.equal(gta6TrophyState(progress, byHand), "done");
  const reached = gta6TrophiesDone(progress);
  toggleGta6Trophy(progress, byHand.id);
  assert.equal(gta6TrophiesDone(progress), reached - 1);
});

test("vehicle names find their class with or without accents, year and case", () => {
  assert.equal(gta6VehicleClassOf("bravado banshee"), "Sportwagen");
  assert.equal(gta6VehicleClassOf("Mein Camper"), null);
  assert.equal(gta6VehicleClassOf(" "), null);
  assert.deepEqual(
    searchGta6Vehicles("ubermacht sent").map(({ name }) => name.replace(/^’\d\d /, "")),
    ["Übermacht Sentinel"],
  );
  assert.ok(searchGta6Vehicles("a", 4).length === 4);
  assert.deepEqual(searchGta6Vehicles("  "), []);
});

test("amounts are read the way people write them here", () => {
  for (const [text, value] of [
    ["1.250.000", 1_250_000],
    ["1.250.000,50 $", 1_250_000.5],
    ["22.5", 22.5],
    ["22,5", 22.5],
    ["$ 900", 900],
    ["viel", 0],
    ["", 0],
  ] as const)
    assert.equal(parseGta6Amount(text), value, text);
});

test("every area of the map belongs to a known place", () => {
  assert.equal(GTA6_REGIONS.length, 6);
  assert.equal(gta6RegionOf("ocean beach")?.slug, "vice-city");
  assert.equal(gta6RegionOf("Mount Kalaga")?.slug, "kalaga");
  assert.equal(gta6RegionOf(""), null);
  const slugs = new Set(GTA6_REGIONS.map(({ slug }) => slug));
  assert.ok(GTA6_CHAPTERS.every(({ region }) => slugs.has(region)));
});

test("a save from before the lists keeps everything that was entered", () => {
  const old = {
    money: 700,
    moneyLog: [],
    storyPercent: 35,
    missions: [
      { id: "starter-1", title: "Prolog abschließen", chapter: "Prolog", done: true },
      {
        id: "starter-5",
        title: "Erster Tuning-Lauf gemacht",
        chapter: "Vice City",
        done: false,
      },
      { id: "starter-4", title: "Selbst umbenannt", chapter: "Vice City", done: false },
      { id: "m1", title: "Boot kaufen", chapter: "Keys", done: false },
    ],
    garage: [],
    collectibles: [],
    markers: [{ id: "k1", label: "Hafen", category: "Shop", note: "" }],
    updatedAt: "2026-12-20T10:00:00.000Z",
  };
  for (const progress of [normalizeGta6Progress(old), parseGta6Import(JSON.stringify(old))]) {
    assert.deepEqual(progress.guide, createGta6Guide());
    assert.equal(progress.storyPercent, 35);
    assert.deepEqual(progress.markers, old.markers);
  }
  assert.deepEqual(
    normalizeGta6Progress(old).missions.map(({ title }) => title),
    ["Prolog abschließen", "Selbst umbenannt", "Boot kaufen"],
  );
  assert.deepEqual(createGta6Progress().missions, []);
});

test("damaged lists are cleaned instead of breaking the hub", () => {
  assert.deepEqual(normalizeGta6Guide(null), createGta6Guide());
  assert.deepEqual(
    normalizeGta6Guide({
      missions: [GTA6_STORY[0].id, GTA6_STORY[0].id, "weg", 4],
      trophies: "alle",
      counts: { vehicles: 9999, unknown: 3, animals: "12" },
      vehicles: [GTA6_VEHICLE_MODELS[1], "DeLorean"],
      spoilers: "ja",
    }),
    {
      missions: [GTA6_STORY[0].id],
      trophies: [],
      counts: { vehicles: 277 },
      vehicles: [GTA6_VEHICLE_MODELS[1]],
      spoilers: false,
    },
  );
});
