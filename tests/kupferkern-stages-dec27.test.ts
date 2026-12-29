import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  addKupferkernStars,
  KUPFERKERN_LEVELS,
  readKupferkernMessage,
  readKupferkernProgress,
} from "../src/lib/kupferkern-progress";

type Piece = {
  id: string;
  x: number;
  y: number;
  kind: string;
  rotation: number;
  solution: number;
  wired: boolean;
  fixed: boolean;
};
type Stage = {
  cols: number;
  rows: number;
  source: { x: number; y: number };
  cores: Array<{ x: number; y: number }>;
  pieces: Piece[];
  par: number;
};

function start() {
  const html = readFileSync("private-game-preview/kupferkern.html", "utf8");
  const script = html.match(/<script>([\s\S]+?)<\/script>/)?.[1];
  assert.ok(script);
  const doc = { activeElement: null as ElementMock | null };
  class ElementMock {
    children: ElementMock[] = [];
    handlers: Record<string, () => void> = {};
    disabled = false;
    hidden = false;
    powered = false;
    open = false;
    textContent = "";
    className = "";
    style = { setProperty() {} };
    classList = {
      toggle: (_name: string, value: boolean) => {
        this.powered = value;
      },
    };
    setAttribute() {}
    append(...elements: ElementMock[]) {
      this.children.push(...elements);
    }
    replaceChildren() {
      this.children = [];
    }
    addEventListener(name: string, handler: () => void) {
      this.handlers[name] = handler;
    }
    click() {
      if (!this.disabled) this.handlers.click?.();
    }
    showModal() {
      this.open = true;
    }
    close() {
      this.open = false;
      this.handlers.close?.();
    }
    focus() {
      doc.activeElement = this;
    }
  }
  const els: Record<string, ElementMock> = {};
  const api = runInNewContext(
    script +
      `\n({ STAGE_COUNT, getStage, tracePower, turnsLeft, takeProgress, isOpen, openStage, get stage(){return stage}, get pieces(){return pieces}, get moves(){return moves}, get stageIndex(){return stageIndex}, get paused(){return paused}, get solved(){return solved} })`,
    {
      document: Object.assign(doc, {
        getElementById: (id: string) => (els[id] ??= new ElementMock()),
        createElement: () => new ElementMock(),
        createElementNS: () => new ElementMock(),
      }),
    },
  ) as {
    STAGE_COUNT: number;
    getStage: (index: number) => Stage;
    tracePower: (stage?: Stage, pieces?: Piece[]) => { powered: boolean; lit: number };
    turnsLeft: (piece: Piece) => number;
    takeProgress: (value: unknown) => void;
    isOpen: (index: number) => boolean;
    openStage: (index: number) => void;
    stage: Stage;
    pieces: Piece[];
    moves: number;
    stageIndex: number;
    paused: boolean;
    solved: Record<string, number>;
  };
  const cell = (x: number, y: number) => els.board.children[y * api.stage.cols + x].children[0];
  const solve = () => {
    for (const { id } of api.pieces.filter((piece) => piece.wired))
      for (let n = 0; n < 4; n++) {
        const piece = api.pieces.find((one) => one.id === id)!;
        if (api.tracePower().powered || !api.turnsLeft(piece)) break;
        cell(piece.x, piece.y).click();
      }
  };
  return { api, els, doc, cell, solve };
}

test("Kupferkern: sixty different puzzles, every one solvable and none solved at the start", () => {
  const { api } = start();
  assert.equal(api.STAGE_COUNT, KUPFERKERN_LEVELS);
  const seen = new Set<string>();
  for (let index = 0; index < api.STAGE_COUNT; index++) {
    const stage = api.getStage(index);
    const spots = new Set(
      [stage.source, ...stage.cores, ...stage.pieces].map((o) => `${o.x},${o.y}`),
    );
    assert.equal(spots.size, 1 + stage.cores.length + stage.pieces.length, `${index + 1} overlaps`);
    assert.equal(api.tracePower(stage, stage.pieces).powered, false, `${index + 1} starts solved`);
    // Only pieces that can be turned are turned here, so a screwed one never blocks the way.
    const turned = stage.pieces.map((piece) =>
      piece.wired && !piece.fixed ? { ...piece, rotation: piece.solution } : piece,
    );
    assert.equal(api.tracePower(stage, turned).powered, true, `${index + 1} cannot be solved`);
    assert.ok(stage.par > 0);
    assert.ok(stage.cols <= 6, "fields stay large enough for a finger");
    seen.add(JSON.stringify(stage));
  }
  assert.equal(seen.size, api.STAGE_COUNT);
  // The same number is the same puzzle on every visit.
  assert.equal(JSON.stringify(start().api.getStage(41)), JSON.stringify(api.getStage(41)));
});

test("Kupferkern: undo, pause, focus, stars and the way to the next puzzle", () => {
  const { api, els, doc, cell, solve } = start();
  const initial = api.pieces[0].rotation;
  cell(1, 2).focus();
  cell(1, 2).click();
  assert.equal(api.moves, 1);
  assert.equal(doc.activeElement, cell(1, 2));
  const previous = cell(1, 2);
  els.pause.click();
  assert.equal(api.paused, true);
  assert.equal(els["pause-dialog"].open, true);
  assert.equal(cell(1, 2).disabled, true);
  for (const id of ["undo", "reset", "hint", "stage"]) assert.equal(els[id].disabled, true, id);
  previous.handlers.click?.(); // stale click may not mutate the paused grid
  for (const id of ["reset", "undo", "hint", "stage"]) els[id].handlers.click?.();
  assert.equal(api.moves, 1);
  assert.equal(els["levels-dialog"].open, false);
  assert.match(els["status-text"].textContent, /pausiert/);
  els.resume.click();
  assert.equal(api.paused, false);
  assert.equal(doc.activeElement, els.pause);
  els.undo.click();
  assert.equal(api.moves, 0);
  assert.equal(api.pieces[0].rotation, initial);
  els.next.handlers.click?.();
  assert.equal(api.stageIndex, 0);
  solve();
  assert.equal(api.tracePower().powered, true);
  assert.equal(api.moves, api.stage.par);
  assert.equal(els.stars.textContent, "★★★");
  assert.equal(api.solved[0], 3);
  assert.equal(els.undo.disabled, true);
  assert.equal(els.next.hidden, false);
  assert.equal(doc.activeElement, els.next);
  els.next.click();
  assert.equal(api.stageIndex, 1);
  assert.equal(api.moves, 0);
});

test("Kupferkern: hints always lead to the solution, cost moves and can be undone", () => {
  const { api, els } = start();
  els.hint.click();
  assert.equal(api.moves, 3);
  els.undo.click();
  assert.equal(api.moves, 0);
  for (const index of [0, 13, 29, 44, 59]) {
    api.takeProgress(Object.fromEntries(Array.from({ length: index }, (_, i) => [i, 1])));
    api.openStage(index);
    assert.equal(api.stageIndex, index);
    for (let n = 0; n < 60 && !api.tracePower().powered; n++) els.hint.click();
    assert.equal(api.tracePower().powered, true, `hints do not solve ${index + 1}`);
  }
  assert.equal(els.next.hidden, true);
  assert.match(els["status-text"].textContent, /Letztes Rätsel gelöst/);
});

test("Kupferkern: three unsolved puzzles stay open and progress goes on where it stopped", () => {
  const { api } = start();
  assert.deepEqual([0, 1, 2, 3].map(api.isOpen), [true, true, true, false]);
  api.openStage(3);
  assert.equal(api.stageIndex, 0);
  api.takeProgress({ 0: 3, 1: 1, 2: 9, 3: "x", 99: 3, __proto__: null });
  assert.deepEqual({ ...api.solved }, { 0: 3, 1: 1 });
  assert.equal(api.stageIndex, 2);
  // A late answer never pulls a chosen puzzle away.
  api.takeProgress({ 2: 1 });
  assert.equal(api.stageIndex, 2);
});

test("Alo keeps the best stars per account and trusts only the game itself", () => {
  const store = new Map<string, string>();
  const before = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  } as unknown as typeof globalThis.window;
  try {
    addKupferkernStars("a", 4, 3);
    addKupferkernStars("a", 4, 1);
    addKupferkernStars("b", 4, 1);
    assert.deepEqual(readKupferkernProgress("a"), { 4: 3 });
    assert.deepEqual(readKupferkernProgress("b"), { 4: 1 });
    for (const key of store.keys()) store.set(key, "{broken");
    assert.deepEqual(readKupferkernProgress("a"), {});
  } finally {
    globalThis.window = before;
  }
  const frame = {} as Window;
  const from = (data: unknown, source: unknown = frame, origin = "null") =>
    readKupferkernMessage({ source, origin, data } as MessageEvent, frame);
  const message = { type: "alo:kupferkern:solved:v1", level: 5, stars: 2 };
  assert.deepEqual(from(message), { type: "solved", level: 5, stars: 2 });
  assert.deepEqual(from({ type: "alo:kupferkern:ready:v1" }), { type: "ready" });
  for (const bad of [{ level: 60 }, { level: -1 }, { level: "5" }, { stars: 4 }, { stars: 0 }])
    assert.equal(from({ ...message, ...bad }), null);
  assert.equal(from(message, {}), null);
  assert.equal(from(message, frame, "https://alo.example"), null);
  assert.equal(from(null), null);
});
