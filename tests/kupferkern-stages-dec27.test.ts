import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("Kupferkern: three solvable stages, undo, focus and explicit progression", () => {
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
  const els = Object.fromEntries(
    [
      "board",
      "moves",
      "status",
      "status-text",
      "reset",
      "undo",
      "next",
      "stage",
      "pause",
      "pause-dialog",
      "resume",
    ].map((id) => [id, new ElementMock()]),
  );
  const document = Object.assign(doc, {
    getElementById: (id: string) => els[id],
    createElement: () => new ElementMock(),
    createElementNS: () => new ElementMock(),
  });
  type Piece = { x: number; y: number; rotation: number; kind: string };
  const api = runInNewContext(
    script +
      `\n({ stages, tracePower, getPiecePorts, get pieces(){return pieces}, get moves(){return moves}, get stageIndex(){return stageIndex}, get paused(){return paused}, DELTAS, SOURCE, CORE })`,
    { document },
  ) as {
    stages: Piece[][];
    pieces: Piece[];
    moves: number;
    stageIndex: number;
    paused: boolean;
    tracePower: () => { powered: boolean; visited: Set<string> };
    getPiecePorts: (piece: Piece) => string[];
    DELTAS: Record<string, { x: number; y: number }>;
    SOURCE: { x: number; y: number };
    CORE: { x: number; y: number };
  };
  const find = (x: number, y: number) => els.board.children[y * 5 + x].children[0];
  assert.equal(api.stages.length, 3);
  assert.equal(api.pieces.length, 5);
  const initial = api.pieces[0].rotation;
  find(1, 2).focus();
  find(1, 2).click();
  assert.equal(api.moves, 1);
  assert.equal(doc.activeElement, find(1, 2));
  const previous = find(1, 2);
  els.pause.click();
  assert.equal(api.paused, true);
  assert.equal(els["pause-dialog"].open, true);
  assert.equal(find(1, 2).disabled, true);
  assert.equal(els.undo.disabled, true);
  assert.equal(els.reset.disabled, true);
  previous.handlers.click?.(); // stale click may not mutate the paused grid
  els.reset.handlers.click?.();
  els.undo.handlers.click?.();
  assert.equal(api.moves, 1);
  assert.match(els["status-text"].textContent, /pausiert/);
  els.resume.click();
  assert.equal(api.paused, false);
  assert.equal(doc.activeElement, els.pause);
  assert.equal(find(1, 2).disabled, false);
  els.undo.click();
  assert.equal(api.moves, 0);
  assert.equal(api.pieces[0].rotation, initial);
  assert.equal(doc.activeElement, find(1, 2));
  for (let stage = 0; stage < 3; stage++) {
    assert.equal(api.tracePower().powered, false);
    els.next.click();
    assert.equal(api.stageIndex, stage);
    const path = [
      [api.SOURCE.x, api.SOURCE.y],
      ...api.pieces.map(({ x, y }) => [x, y]),
      [api.CORE.x, api.CORE.y],
    ];
    for (let i = 0; i < api.pieces.length; i++) {
      const { x, y } = api.pieces[i];
      const dir = ([a, b]: number[]) =>
        Object.keys(api.DELTAS).find(
          (key) => api.DELTAS[key].x === a - x && api.DELTAS[key].y === b - y,
        )!;
      const ports = [dir(path[i]), dir(path[i + 2])];
      for (
        let n = 0;
        n < 4 && !ports.every((port) => api.getPiecePorts(api.pieces[i]).includes(port));
        n++
      )
        find(x, y).click();
      assert.ok(ports.every((port) => api.getPiecePorts(api.pieces[i]).includes(port)));
    }
    assert.equal(api.tracePower().powered, true);
    assert.equal(api.tracePower().visited.size, api.pieces.length + 2);
    assert.equal(els.status.powered, true);
    assert.equal(els.next.hidden, stage === 2);
    if (stage < 2) {
      els.pause.click();
      assert.equal(els.next.disabled, true);
      els.next.handlers.click?.();
      assert.equal(api.stageIndex, stage);
      assert.equal(api.tracePower().powered, true);
      els.resume.click();
      assert.equal(els.next.disabled, false);
      els.next.click();
      assert.equal(api.stageIndex, stage + 1);
      assert.equal(api.moves, 0);
      assert.equal(els.undo.disabled, true);
    }
  }
  els.reset.click();
  assert.equal(api.stageIndex, 2);
  assert.equal(api.moves, 0);
  assert.equal(api.tracePower().powered, false);
});
