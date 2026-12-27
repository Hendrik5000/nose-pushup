import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const html = readFileSync("private-game-preview/grid-defense.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];

function boot() {
  const elements = new Map<string, Fake>();
  const frames: Array<(now: number) => void> = [];
  class Fake {
    textContent = "";
    innerHTML = "";
    hidden = false;
    disabled = false;
    open = false;
    value = 0;
    max = 0;
    width = 832;
    height = 576;
    dataset: Record<string, string> = {};
    handlers = new Map<string, (event: unknown) => void>();
    addEventListener(type: string, handler: (event: unknown) => void) {
      this.handlers.set(type, handler);
    }
    fire(type = "click", event: unknown = {}) {
      this.handlers.get(type)?.(event);
    }
    setAttribute() {}
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 832, height: 576 };
    }
    getContext() {
      return new Proxy({}, { get: () => () => {} });
    }
  }
  const el = (id: string) => {
    if (!elements.has(id)) elements.set(id, new Fake());
    return elements.get(id)!;
  };
  const towers = ["pulse", "rapid", "mortar", "chill"].map((kind) => {
    const b = new Fake();
    b.dataset.tower = kind;
    return b;
  });
  const doc = { getElementById: el, querySelectorAll: () => towers };
  runInNewContext(script, {
    document: doc,
    performance: { now: () => 0 },
    requestAnimationFrame: (cb: (now: number) => void) => frames.push(cb),
  });
  let now = 0;
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) {
      now += 40;
      frames.shift()!(now);
    }
  };
  return { el, towers, advance };
}

test("wave planner uses actual queue counts, with no counting of a spawn twice", () => {
  const { el, advance } = boot();
  assert.equal(el("wavePlanTitle").textContent, "Nächste Welle 1");
  assert.equal(el("planBasic").textContent, "8");
  assert.equal(el("planRunner").textContent, "0");
  el("startWave").fire();
  advance(30);
  assert.equal(el("wavePlanTitle").textContent, "Welle 1");
  assert.equal(el("wavePlanSummary").textContent, "8 verbleibend");
  assert.equal(el("enemyValue").textContent, "8");
});

test("cancel restart freezes the running wave while open and retains progress", () => {
  const { el, advance } = boot();
  el("startWave").fire();
  advance(80);
  el("resetButton").fire();
  assert.equal(el("resetDialog").open, true);
  assert.match(el("resetDescription").textContent, /Welle 1/);
  const energy = el("coreValue").textContent;
  advance(4000);
  assert.equal(el("coreValue").textContent, energy);
  el("cancelReset").fire();
  assert.equal(el("waveValue").textContent, "1");
  assert.match(el("runStats").textContent, /Abgebrochen: 0/);
  el("resetButton").fire();
  el("confirmReset").fire();
  assert.equal(el("waveValue").textContent, "0");
  assert.match(el("runStats").textContent, /Beendet: 0 · Abgebrochen: 1/);
});

test("building a tower protects setup progress before the first wave", () => {
  const { el, towers } = boot();
  towers[0].fire();
  el("board").fire("pointerdown", { clientX: 32, clientY: 32, preventDefault() {} });
  assert.equal(el("creditsValue").textContent, "250");
  el("resetButton").fire();
  assert.match(el("resetDescription").textContent, /1 Turm/);
  el("cancelReset").fire();
  assert.equal(el("creditsValue").textContent, "250");
});

test("a fresh restart and a game-over restart are not recorded as aborted", () => {
  const { el, advance } = boot();
  el("resetButton").fire();
  assert.equal(el("resetDialog").open, false);
  el("startWave").fire();
  // First wave has only eight opponents; two waves eventually exhaust core.
  advance(4000);
  if (el("coreValue").textContent !== "0") {
    el("startWave").fire();
    advance(4000);
  }
  assert.equal(el("coreValue").textContent, "0");
  assert.equal(el("wavePlanTitle").textContent, "Runde beendet");
  assert.match(el("runStats").textContent, /Beendet: 1 · Abgebrochen: 0/);
  advance(1000);
  assert.match(el("runStats").textContent, /Beendet: 1 · Abgebrochen: 0/);
  el("resetButton").fire();
  assert.equal(el("resetDialog").open, false);
  assert.equal(el("coreValue").textContent, "100");
  assert.match(el("runStats").textContent, /Beendet: 1 · Abgebrochen: 0/);
});

test("completed wave updates best exactly once and next roster matches upcoming rules", () => {
  const { el, advance } = boot();
  el("startWave").fire();
  advance(4000);
  assert.equal(el("wavePlanTitle").textContent, "Nächste Welle 2");
  assert.equal(el("planBasic").textContent, "7");
  assert.equal(el("planRunner").textContent, "3");
  assert.match(el("runStats").textContent, /Geschaffte Wellen: 1 · Sitzungsbestwert: 1/);
  const credits = el("creditsValue").textContent;
  advance(1000);
  assert.equal(el("creditsValue").textContent, credits);
  el("resetButton").fire();
  el("confirmReset").fire();
  assert.match(el("runStats").textContent, /Geschaffte Wellen: 0 · Sitzungsbestwert: 1/);
});

test("the tactical HUD displays actual kernel energy and wave progress without double counting", () => {
  const { el, advance } = boot();
  assert.equal(el("coreValue").textContent, "100");
  assert.equal(el("coreMeter").value, 100);
  assert.equal(el("waveProgressText").textContent, "0 / 8");
  assert.equal(el("waveMeter").max, 8);
  el("startWave").fire();
  advance(30);
  assert.equal(el("waveProgressText").textContent, "0 / 8");
  assert.equal(el("enemyValue").textContent, "8");
  advance(800);
  assert.equal(el("coreMeter").value, Number(el("coreValue").textContent));
  assert.equal(
    el("waveProgressText").textContent,
    8 - Number(el("enemyValue").textContent) + " / 8",
  );
  assert.equal(el("waveMeter").value, 8 - Number(el("enemyValue").textContent));
  assert.ok(el("waveMeter").value > 0 && el("waveMeter").value < 8);
});

test("pause is a real modal that freezes the wave and protects credits and tower placement", () => {
  const { el, towers, advance } = boot();
  towers[0].fire();
  el("startWave").fire();
  advance(30);
  el("pauseButton").fire();
  assert.equal(el("pauseDialog").open, true);
  assert.equal(el("pauseCore").textContent, "100%");
  assert.equal(el("pauseWave").textContent, "1");
  assert.equal(el("pauseEnemies").textContent, "8");
  const values = ["waveValue", "coreValue", "creditsValue", "enemyValue"].map(
    (id) => el(id).textContent,
  );
  towers[1].fire();
  el("board").fire("pointerdown", { clientX: 32, clientY: 32, preventDefault() {} });
  el("sellButton").fire();
  advance(4000);
  assert.deepEqual(
    ["waveValue", "coreValue", "creditsValue", "enemyValue"].map((id) => el(id).textContent),
    values,
  );
  el("resumeButton").fire();
  assert.equal(el("pauseDialog").open, false);
  assert.equal(el("pauseButton").textContent, "Pause");
  advance(4000);
  assert.notEqual(el("coreValue").textContent, "100");
});

test("restart from pause is confirmed, cancel returns to pause, Escape resumes", () => {
  const { el, towers, advance } = boot();
  towers[0].fire();
  el("board").fire("pointerdown", { clientX: 32, clientY: 32, preventDefault() {} });
  el("pauseButton").fire();
  el("pauseRestart").fire();
  assert.equal(el("pauseDialog").open, false);
  assert.equal(el("resetDialog").open, true);
  el("resetDialog").fire("cancel", { preventDefault() {} });
  assert.equal(el("resetDialog").open, false);
  assert.equal(el("pauseDialog").open, true);
  assert.equal(el("creditsValue").textContent, "250");
  advance(100);
  el("pauseDialog").fire("cancel", { preventDefault() {} });
  assert.equal(el("pauseDialog").open, false);
  assert.equal(el("creditsValue").textContent, "250");
  el("pauseButton").fire();
  el("pauseRestart").fire();
  el("confirmReset").fire();
  assert.equal(el("pauseDialog").open, false);
  assert.equal(el("resetDialog").open, false);
  assert.equal(el("creditsValue").textContent, "320");
  assert.match(el("runStats").textContent, /Abgebrochen: 1/);
  assert.match(html, /<dialog id="pauseDialog"[^>]*aria-labelledby="pauseTitle"/);
});
