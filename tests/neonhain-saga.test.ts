import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseNeonhainSaga } from "../src/lib/neonhain-local-saves";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
const logic = html.slice(
  html.indexOf("const sagaScenes ="),
  html.indexOf("function startGame() {", html.indexOf("const sagaScenes =")),
);
function play() {
  const state = { phase: "intro", x: 0, z: 0, speed: 0, onFoot: false };
  const street = {
    extras: [],
    owned: new Map(),
    health: 100,
    weapon: null as string | null,
    clock: 0,
  };
  const output = runInNewContext(
    logic +
      `
 sagaPaint=()=>{};
 let actions=[];
 sagaScreen=(tag,title,body,buttons)=>{actions=buttons};
 returnValue={sagaSignal,sagaPlans,street,sagaCargo,sagaOffer,sagaRoute,get encounter(){return sagaEncounter},get progress(){return saga},get actions(){return actions},sagaTick,sagaGoal,sagaHub,sagaDrive,parseSaga,sagaScenes,sagaStop,sagaFinal,sagaForks,sagaEcho};
 `,
    {
      state,
      street,
      flatDistance: (a: typeof state, b: typeof state) => Math.hypot(a.x - b.x, a.z - b.z),
      streetSpot: (x: number, z: number) => ({ x, z }),
      say() {},
      WEAPONS: { pistol: { mag: 15 } },
      selectWeapon(id: string) {
        street.weapon = id;
      },
      weaponOut: () => !!street.weapon,
      canHoldWeapon: () => true,
      streetSound() {},
      updateArmed() {},
      steerActor() {},
      gl: true,
      graphicsLost: false,
      graphicsRefused: false,
      airFlight: null,
      vectorFlight: null,
      KMH_FACTOR: 3.6,
      window: { parent: { postMessage() {} } },
      document: { getElementById: () => ({ addEventListener() {} }) },
      personalDestination: null,
      personalStops: [],
      syncActiveWaypoint() {},
      setPersonalDestination() {},
      travelHint() {},
      cancelAnimationFrame() {},
      startGame() {
        state.phase = "running";
      },
      togglePause() {
        state.phase = "paused";
      },
    },
  );
  function arrive() {
    const target = output.sagaGoal();
    Object.assign(state, { x: target.x, z: target.z, onFoot: target.kind === 3, speed: 0 });
    if (target.action === "pace") state.speed = 6;
    if (["brake", "launch"].includes(target.action)) {
      output.sagaTick(1.1);
      return;
    }
    output.sagaTick(0.02);
    if (!target.action || target.action === "gate") return;
    output.sagaOffer()?.act();
    if (target.action === "tune") {
      const [wave, height, phase] = output.sagaSignal(output.progress.step);
      for (const [index, count] of [wave - 1, height - 1, phase].entries())
        for (let i = 0; i < count; i++) choose(index);
      assert.equal(output.actions[0][0], "Aufnahme sichern");
      choose();
      return;
    }
    if (target.action === "board") {
      for (const value of [...output.sagaPlans[output.progress.step], "Ablauf prüfen"])
        choose(output.actions.findIndex(([label]: [string]) => label === value));
      return;
    }
    const e = output.encounter;
    if (e) {
      for (const enemy of e.enemies) enemy.down = {};
      if (e.ally) {
        Object.assign(e.ally, e.safe);
        Object.assign(state, e.safe);
      }
      output.sagaTick(0.02);
    }
    if (target.action === "search") output.sagaTick(2.6);
    if (target.action === "repair") {
      const sum = [5, 7, 8, 11, 12, 14][(output.progress.step + 3 * output.progress.beat) % 6];
      const first = [2, 3, 5].find((v) => [3, 5, 9].includes(sum - v) && v < sum - v)!;
      for (const value of [first, sum - first])
        choose(output.actions.findIndex(([label]: [string]) => label === value + " A"));
    }
  }
  function choose(index = 0) {
    output.actions[index][1]();
  }
  return { output, state, choose, arrive };
}
test("4 prequel drives and 80 campaign chapters reach all five endings via actions", () => {
  for (let ending = 0; ending < 5; ending++) {
    const { output: g, choose, arrive } = play();
    if (ending === 4)
      for (let k = 0; k < 4; k++) {
        g.sagaDrive(3, false);
        arrive();
        arrive();
      }
    g.sagaHub();
    assert.equal(g.sagaScenes.length, 84);
    for (let i = 0; i < 84; i++) {
      choose();
      while (g.actions[0][0] === "Weiter") choose();
      choose();
      assert.equal(g.progress.route, 10);
      arrive();
      assert.equal(g.progress.leg, 1);
      assert.ok(parseNeonhainSaga(g.progress));
      for (let j = 0; j < 11 && g.progress.leg === 1; j++) arrive();
      assert.equal(g.progress.leg, 2);
      assert.deepEqual(
        JSON.parse(JSON.stringify(g.parseSaga(g.progress))),
        parseNeonhainSaga(JSON.parse(JSON.stringify(g.progress))),
      );
      assert.ok(parseNeonhainSaga(g.progress));
      g.sagaHub();
      choose();
      if (i < 4) {
        const solution = [1, 0, 2, 1][i];
        choose((solution + 1) % 3);
        assert.equal(g.progress.step, i);
        choose(3);
        choose(1);
        choose(solution);
      }
      choose();
      if (i === 83) choose(ending);
      assert.equal(g.progress.step, i + 1);
      assert.ok(parseNeonhainSaga(g.progress));
    }
    assert.equal(g.progress.ending, ending + 1);
  }
});
test("100 optional routes advance independently, stealth and timer reset the current leg", () => {
  const { output: g, arrive, state } = play();
  for (let j = 0; j < 10; j++)
    for (let k = 0; k < 10; k++) {
      g.sagaDrive(j, false);
      arrive();
      if (j === 1) {
        g.sagaTick(120);
        assert.equal(g.progress.leg, 0);
        arrive();
      }
      if (j === 2) {
        Object.assign(state, g.sagaGoal(), { speed: 21 });
        g.sagaTick(0.1);
        assert.equal(g.progress.leg, 0);
        arrive();
      }
      arrive();
      assert.equal(g.progress.side[j], k + 1);
    }
  assert.equal(g.progress.step, 0);
  assert.equal(parseNeonhainSaga({ ...g.progress, route: 1 }), null);
  assert.equal(parseNeonhainSaga({ ...g.progress, choices: "111" }), null);
  assert.equal(g.parseSaga({ ...g.progress, step: 85 }), null);
});
test("choices belong to their story beats, change follow-up dialogue and gate special endings", () => {
  const { output: g } = play();
  const titles = Object.keys(g.sagaForks).map((n) => g.sagaScenes[Number(n)][0]);
  assert.deepEqual(titles, [
    "Der erste große Auftrag",
    "Vertrauensfrage",
    "Der Preis des Erfolgs",
    "Die Jagd",
    "Die Plünderer",
    "Schutzgeld",
    "Keine Zeit mehr",
    "Familie",
    "Die Stimme der Stadt",
    "Ein letzter Anruf",
    "Feinde",
  ]);
  for (const key of Object.keys(g.sagaForks)) {
    g.progress.choices = "0".repeat(11);
    const first = g.sagaEcho(Number(key) + 1);
    g.progress.choices = "1".repeat(11);
    assert.notEqual(first, g.sagaEcho(Number(key) + 1));
  }
  g.sagaFinal();
  assert.equal(g.actions.length, 3);
});
test("skipping the prequel film does not skip gameplay or add progress", () => {
  const { output: g, choose } = play();
  g.sagaHub();
  choose();
  assert.equal(g.actions[1][0], "Überspringen");
  choose(1);
  assert.equal(g.actions[0][0], "Zur Fahrt");
  assert.equal(g.progress.step, 0);
  choose();
  assert.equal(g.progress.leg, 0);
});
test("two sealed packages require individual foot pickups and survive a checkpoint", () => {
  const { output: g, state, arrive } = play();
  g.progress.step = 15;
  g.sagaDrive(10, false);
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: false });
  g.sagaTick(0.1);
  assert.equal(g.sagaOffer(), null);
  state.onFoot = true;
  const pickup = g.sagaOffer();
  pickup.act();
  pickup.act();
  assert.equal(g.sagaCargo(), 1);
  const save = parseNeonhainSaga(g.progress);
  assert.ok(save);
  assert.equal(parseNeonhainSaga({ ...save, beat: -1 }), null);
  assert.equal(g.parseSaga({ ...save, elapsed: Infinity }), null);
  const next = play();
  Object.assign(next.output.progress, next.output.parseSaga(save));
  next.output.sagaDrive(10, true);
  assert.equal(next.output.sagaCargo(), 1);
  next.arrive();
  assert.equal(next.output.sagaCargo(), 2);
  next.arrive();
  assert.equal(next.output.sagaCargo(), 0);
  assert.equal(next.output.progress.leg, 2);
});
test("escort failure removes actors and loan, retry requires both people at the light", () => {
  const { output: g, state, arrive } = play();
  g.progress.step = 19;
  g.sagaDrive(10, false);
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: true });
  g.sagaOffer().act();
  assert.ok(g.street.owned.has("pistol"));
  g.encounter.ally.down = {};
  g.sagaTick(0.1);
  assert.equal(state.phase, "paused");
  assert.equal(g.progress.beat, 0);
  assert.equal(g.street.extras.length, 0);
  assert.equal(g.street.owned.size, 0);
  g.sagaDrive(10, true);
  g.sagaOffer().act();
  Object.assign(state, g.encounter.safe);
  g.sagaTick(0.1);
  assert.equal(g.progress.beat, 0);
  Object.assign(g.encounter.ally, g.encounter.safe);
  g.sagaTick(0.1);
  assert.equal(g.progress.beat, 1);
});
test("guards must fall, and leaving a search interrupts progress", () => {
  const { output: g, state, arrive } = play();
  g.progress.step = 27;
  const gun = { mag: 0, stock: 0 };
  g.street.owned.set("pistol", gun);
  g.sagaDrive(10, false);
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: true });
  g.sagaOffer().act();
  g.encounter.enemies[0].down = {};
  g.sagaTick(0.1);
  assert.equal(g.progress.beat, 0);
  g.encounter.enemies[1].down = {};
  g.sagaTick(0.1);
  assert.equal(g.street.owned.get("pistol"), gun);
  Object.assign(state, g.sagaGoal());
  g.sagaOffer().act();
  g.sagaTick(1);
  state.x += 8;
  g.sagaTick(2);
  assert.equal(g.progress.leg, 1);
  arrive();
  assert.equal(g.progress.leg, 2);
});
test("weather is scoped to the mission and allies change the escape", () => {
  const { output: g, state } = play();
  const sky = Object.assign(state, { weather: "clear", weatherClock: 7, timeOfDay: 0.4 });
  g.progress.step = 57;
  g.sagaDrive(10, false);
  assert.equal(sky.weather, "rain");
  g.sagaStop();
  assert.equal(sky.weather, "clear");
  assert.equal(sky.timeOfDay, 0.4);
  g.progress.step = 79;
  g.progress.choices = "11111111110";
  assert.equal(g.sagaRoute(10).length, 5);
  g.progress.choices = "00000000001";
  assert.equal(g.sagaRoute(10).length, 2);
});
test("an overload leaves the fuse box unsolved and the correct pair restores power", () => {
  const { output: g, state, arrive, choose } = play();
  g.progress.step = 36;
  g.sagaDrive(10, false);
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: true });
  g.sagaOffer().act();
  choose(3);
  choose(2);
  assert.equal(state.phase, "paused");
  assert.equal(g.progress.beat, 0);
  choose(0);
  choose(0);
  assert.equal(state.phase, "running");
  assert.equal(g.progress.beat, 1);
});
test("planning needs a valid ordering, supports undo and cannot skip a failed rehearsal", () => {
  const { output: g, choose, arrive, state } = play();
  g.progress.step = 13;
  g.sagaDrive(10, false);
  arrive();
  arrive();
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: true });
  g.sagaOffer().act();
  const pick = (name: string) => choose(g.actions.findIndex(([label]: [string]) => label === name));
  const [a, b, c] = g.sagaPlans[13];
  for (const value of [a, c, b, "Ablauf prüfen"]) pick(value);
  assert.equal(state.phase, "paused");
  assert.equal(g.progress.beat, 2);
  for (const value of ["Letzte Karte zurück", "Letzte Karte zurück", b, c, "Ablauf prüfen"])
    pick(value);
  assert.equal(state.phase, "running");
  assert.equal(g.progress.beat, 3);
});
test("driving rehearsal enforces speed and a continuous stop, timeout keeps the setup", () => {
  const { output: g, state, arrive } = play();
  g.progress.step = 68;
  g.progress.choices = "00000000";
  g.sagaDrive(10, false);
  for (let i = 0; i < 4; i++) arrive();
  assert.equal(g.sagaGoal().action, "pace");
  Object.assign(state, g.sagaGoal(), { speed: 14, onFoot: false });
  g.sagaTick(0.1);
  assert.equal(g.progress.beat, 3);
  state.onFoot = true;
  state.speed = 6;
  g.sagaTick(0.1);
  assert.equal(g.progress.beat, 3);
  arrive();
  Object.assign(state, g.sagaGoal(), { speed: 0 });
  g.sagaTick(0.8);
  state.speed = 1;
  g.sagaTick(0.1);
  state.speed = 0;
  g.sagaTick(0.4);
  assert.equal(g.sagaGoal().action, "brake");
  g.sagaTick(0.7);
  assert.equal(g.sagaGoal().action, "launch");
  arrive();
  arrive();
  g.sagaTick(8);
  const saved = parseNeonhainSaga(g.progress);
  assert.equal(saved?.elapsed, 8);
  assert.equal(saved?.beat, 7);
  const next = play();
  Object.assign(next.output.progress, next.output.parseSaga(saved));
  next.output.sagaDrive(10, true);
  next.output.sagaTick(48);
  assert.equal(next.output.sagaGoal().action, "launch");
  assert.equal(next.output.progress.elapsed, 0);
  assert.equal(next.output.progress.beat, 5);
  assert.equal(parseNeonhainSaga({ ...saved, beat: 10 }), null);
});
test("radio clues require a matching phase and explicit save, leaving keeps the checkpoint", () => {
  const { output: g, state, arrive, choose } = play();
  g.progress.step = 64;
  g.progress.choices = "0000000";
  g.sagaDrive(10, false);
  arrive();
  arrive();
  arrive();
  Object.assign(state, g.sagaGoal(), { onFoot: true });
  assert.equal(g.sagaGoal().action, "tune");
  g.sagaOffer().act();
  const [wave, height, phase] = g.sagaSignal(64);
  for (let i = 1; i < wave; i++) choose(0);
  for (let i = 1; i < height; i++) choose(1);
  assert.ok(phase > 0);
  assert.equal(
    g.actions.some(([label]: [string]) => label === "Aufnahme sichern"),
    false,
  );
  choose(g.actions.length - 1);
  assert.equal(g.progress.beat, 2);
  assert.equal(state.phase, "running");
  assert.ok(parseNeonhainSaga(g.progress));
  arrive();
  assert.equal(g.sagaGoal().action, "drop");
});
