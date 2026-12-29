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
  const output = runInNewContext(
    logic +
      `
 sagaPaint=()=>{};
 let actions=[];
 sagaScreen=(tag,title,body,buttons)=>{actions=buttons};
 returnValue={get progress(){return saga},get actions(){return actions},sagaTick,sagaGoal,sagaHub,sagaDrive,parseSaga,sagaScenes,sagaStop,sagaFinal,sagaForks,sagaEcho};
 `,
    {
      state,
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
    output.sagaTick(0.02);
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
      arrive();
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
