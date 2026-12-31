import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const root = process.cwd();
const chess = readFileSync(resolve(root, "private-game-preview/chess.html"), "utf8");
const policy = readFileSync(resolve(root, "src/lib/private-game-policy.ts"), "utf8");
const route = readFileSync(resolve(root, "src/routes/_authenticated/games.tsx"), "utf8");
const catalog = readFileSync(resolve(root, "src/lib/games-catalog.ts"), "utf8");
const scriptBlocks = [...chess.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);

type ChessTestMove = { from: string; to: string; promotion?: string };
type ChessTestGame = {
  fen: () => string;
  moves: (options: { verbose: true }) => Array<{ from: string; to: string }>;
  move: (move: ChessTestMove) => unknown;
  history: () => unknown[];
};
type ChessTestWindow = {
  setTimeout: (callback: () => void) => void;
  AloChess?: { Chess: new () => ChessTestGame };
  AloChessBot?: {
    chooseMove: (game: ChessTestGame, color?: string) => ChessTestMove | null;
  };
};

class FakeElement {
  children: FakeElement[] = [];
  listeners = new Map<string, (event?: { currentTarget: FakeElement }) => void>();
  attributes = new Map<string, string>();
  classes = new Set<string>();
  className = "";
  textContent = "";
  hidden = false;
  open = false;
  disabled = false;
  value = "";
  dataset: Record<string, string> = {};
  scrollTop = 0;
  scrollHeight = 0;
  private html = "";
  readonly tagName: string;
  classList = { add: (...names: string[]) => names.forEach((name) => this.classes.add(name)) };

  constructor(tagName = "div") {
    this.tagName = tagName;
  }

  set innerHTML(value: string) {
    this.html = value;
    this.children = [];
  }

  get innerHTML() {
    return this.html;
  }

  append(child: FakeElement) {
    this.children.push(child);
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }

  addEventListener(name: string, listener: (event?: { currentTarget: FakeElement }) => void) {
    this.listeners.set(name, listener);
  }

  dispatch(name: string) {
    this.listeners.get(name)?.({ currentTarget: this });
  }

  showModal() {
    this.open = true;
  }

  close() {
    this.open = false;
    this.dispatch("close");
  }

  querySelectorAll() {
    return this.children;
  }
}

/** The page runs in a world of its own, whose objects are never strictly equal to ours. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;

function bootChessPage(parent?: { postMessage(message: unknown): void }) {
  assert.equal(
    scriptBlocks.length,
    2,
    "the game should have only its bundled engine and game scripts",
  );
  const ids = [
    "board",
    "status",
    "turn",
    "move-count",
    "pause",
    "pause-dialog",
    "resume",
    "history",
    "history-select",
    "history-review",
    "history-review-label",
    "history-return",
    "notice",
    "description",
    "undo",
    "promotion",
    "opponent",
    "human-color-control",
    "human-color",
    "top-player",
    "bottom-player",
    "reset",
    "reset-confirm",
    "reset-copy",
    "reset-cancel",
    "reset-approve",
    "flip",
  ];
  const elements = new Map(ids.map((id) => [id, new FakeElement()]));
  elements.get("opponent")!.value = "local";
  elements.get("human-color")!.value = "w";
  elements.get("human-color-control")!.hidden = true;
  elements.get("promotion")!.children = ["q", "r", "b", "n"].map((piece) => {
    const button = new FakeElement("button");
    button.dataset.piece = piece;
    return button;
  });
  const document = {
    getElementById: (id: string) => elements.get(id) ?? null,
    createElement: (tagName: string) => new FakeElement(tagName),
    createElementNS: (_namespace: string, tagName: string) => new FakeElement(tagName),
  };
  const timers: Array<() => void> = [];
  const window: ChessTestWindow = {
    setTimeout: (callback: () => void) => {
      timers.push(callback);
    },
  };
  let receive = (_event: { source: unknown; data: unknown }) => {};
  if (parent)
    Object.assign(window, {
      parent,
      addEventListener: (_name: string, listener: typeof receive) => (receive = listener),
    });
  const context = { document, window };
  runInNewContext(scriptBlocks[0], context);
  runInNewContext(scriptBlocks[1], context);
  return {
    elements,
    timers,
    window,
    resume: (match: unknown, source: unknown = parent) =>
      receive({ source, data: { type: "alo:chess:resume:v1", match } }),
  };
}

test("Alo chess remains registered in the authenticated games hub for every account", () => {
  assert.match(policy, /PRIVATE_GAME_IDS = \[/);
  for (const id of ["grid-defense", "kupferkern", "neon-starfighter", "chess"]) {
    assert.ok(policy.includes(`"${id}"`));
  }
  assert.match(route, /createFileRoute\("\/_authenticated\/games"\)/);
  assert.doesNotMatch(route, /getAdminAreaAccess|Adminzugriff/);
  // Die Spiele-Liste lebt zentral in games-catalog.ts (Route + Home-Widget)
  assert.match(route, /ALO_GAMES/);
  assert.match(catalog, /game: "chess"/);
  assert.match(catalog, /title: "Alo Schach"/);
  for (const id of ["grid-defense", "kupferkern", "neon-starfighter", "chess"])
    assert.ok(catalog.includes(id));
});

test("chess bundles the licensed rules engine and keeps the game offline and isolated", () => {
  assert.match(chess, /alo-chess-server-only-v1/);
  assert.match(chess, /Content-Security-Policy/);
  assert.match(chess, /connect-src 'none'/);
  assert.match(chess, /Copyright \(c\) 2025, Jeff Hlywa/);
  assert.match(chess, /Redistribution and use in source and binary forms/);
  assert.match(chess, /chess\.js 1\.4\.0/);
  assert.doesNotMatch(chess, /<script\s+[^>]*src=/i);
  assert.doesNotMatch(scriptBlocks[1], /fetch\s*\(|WebSocket|EventSource|supabase|localStorage/i);
  assert.match(chess, /aria-label="Schachbrett"/);
  assert.match(chess, /prefers-reduced-motion/);
  assert.match(chess, /prefers-color-scheme:light/);
  assert.match(chess, /@media\(max-width:740px\)/);
  assert.match(chess, /Gegen Mira \(lokaler Bot\)/);
  assert.match(chess, /window\.AloChessBot/);
  assert.match(chess, /game\.moves/);
  assert.match(chess, /isCheckmate/);
  assert.match(chess, /isStalemate/);
  assert.match(chess, /pending/);
});

test("the bundled page draws all 64 squares immediately and Mira can make an opening move", () => {
  const { elements, timers } = bootChessPage();
  const board = elements.get("board")!;
  assert.equal(board.children.length, 64);
  assert.equal(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
  assert.equal(elements.get("status")!.textContent, "Partie läuft");

  elements.get("human-color")!.value = "b";
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  assert.equal(elements.get("human-color-control")!.hidden, false);
  assert.equal(timers.length, 1, "Mira should start as White when the player chooses Black");
  timers.shift()!();

  assert.equal(board.children.length, 64);
  assert.match(elements.get("notice")!.textContent, /^Mira spielt .+\.$/);
  assert.notEqual(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
});

test("the local Mira bot returns legal moves without mutating the current position", () => {
  const { window } = bootChessPage();
  const game = new window.AloChess!.Chess();
  const originalFen = game.fen();
  const opening = window.AloChessBot!.chooseMove(game, "w");
  assert.ok(opening);
  assert.ok(
    game
      .moves({ verbose: true })
      .some((move) => move.from === opening.from && move.to === opening.to),
  );
  assert.equal(game.fen(), originalFen);

  for (const color of ["w", "b", "w", "b"]) {
    const move = window.AloChessBot!.chooseMove(game, color);
    assert.ok(move, `the bot should choose a legal move for ${color}`);
    assert.ok(game.move({ from: move.from, to: move.to, promotion: move.promotion }));
  }
  assert.equal(game.history().length, 4);
});

function playOpening(elements: Map<string, FakeElement>) {
  const board = elements.get("board")!;
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e2 "))!.dispatch("click");
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e4 "))!.dispatch("click");
  assert.match(elements.get("history")!.textContent, /e4/);
}

test("reset explicitly names progress and cancel keeps the existing chess game", () => {
  const { elements } = bootChessPage();
  playOpening(elements);
  const history = elements.get("history")!.textContent;
  elements.get("reset")!.dispatch("click");
  assert.equal(elements.get("reset-confirm")!.open, true);
  assert.match(elements.get("reset-copy")!.textContent, /1 Halbzug/);
  assert.equal(elements.get("history")!.textContent, history);
  elements.get("reset-cancel")!.dispatch("click");
  assert.equal(elements.get("reset-confirm")!.open, false);
  assert.equal(elements.get("history")!.textContent, history);
  elements.get("reset-approve")!.dispatch("click");
  assert.equal(elements.get("history")!.textContent, history);
  elements.get("reset")!.dispatch("click");
  elements.get("reset-approve")!.dispatch("click");
  assert.equal(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
});

test("cancelled opponent switch restores settings and does not start a Mira game", () => {
  const { elements, timers } = bootChessPage();
  playOpening(elements);
  const history = elements.get("history")!.textContent;
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  assert.equal(elements.get("reset-confirm")!.open, true);
  assert.equal(elements.get("opponent")!.value, "local");
  elements.get("reset-confirm")!.close();
  assert.equal(elements.get("history")!.textContent, history);
  assert.equal(timers.length, 0);
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  elements.get("reset-approve")!.dispatch("click");
  assert.equal(elements.get("opponent")!.value, "mira");
  assert.equal(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
});

test("a confirmed new match invalidates previously scheduled bot moves", () => {
  const { elements, timers } = bootChessPage();
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  playOpening(elements);
  assert.equal(timers.length, 1);
  elements.get("reset")!.dispatch("click");
  elements.get("reset-approve")!.dispatch("click");
  timers.shift()!();
  assert.equal(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
});

test("cancelled color change preserves the current side and running local bot turn", () => {
  const { elements, timers } = bootChessPage();
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  playOpening(elements);
  elements.get("human-color")!.value = "b";
  elements.get("human-color")!.dispatch("change");
  assert.equal(elements.get("human-color")!.value, "w");
  assert.equal(elements.get("reset-confirm")!.open, true);
  elements.get("reset-cancel")!.dispatch("click");
  timers.shift()!();
  assert.match(elements.get("history")!.textContent, /e4/);
  assert.match(elements.get("notice")!.textContent, /^Mira spielt .+\.$/);
});

test("history replays the actual board without changing the ongoing game", () => {
  const { elements } = bootChessPage();
  const board = elements.get("board")!;
  const square = (name: string) =>
    board.children.find((b) => b.attributes.get("aria-label")?.startsWith(name + " "))!;
  playOpening(elements);
  square("e7").dispatch("click");
  square("e5").dispatch("click");
  const history = elements.get("history")!.textContent;
  assert.match(history, /e4 e5/);
  const selector = elements.get("history-select")!;
  assert.match(selector.children[2].textContent, /Weiß.*e2 → e4/);
  selector.value = "1";
  selector.dispatch("change");
  assert.equal(square("e4").attributes.get("aria-label"), "e4 weiß Bauer");
  assert.equal(square("e7").attributes.get("aria-label"), "e7 schwarz Bauer");
  assert.equal(square("e5").attributes.get("aria-label"), "e5 leer");
  assert.equal(square("e7").disabled, true);
  assert.equal(elements.get("undo")!.disabled, true);
  square("e7").dispatch("click");
  elements.get("undo")!.dispatch("click");
  assert.equal(elements.get("history")!.textContent, history);
  elements.get("history-return")!.dispatch("click");
  assert.equal(square("e5").attributes.get("aria-label"), "e5 schwarz Bauer");
  assert.equal(elements.get("history-review")!.hidden, true);
  assert.equal(elements.get("history")!.textContent, history);
});

test("historical view stays pinned when Mira finishes a scheduled move", () => {
  const { elements, timers } = bootChessPage();
  elements.get("opponent")!.value = "mira";
  elements.get("opponent")!.dispatch("change");
  playOpening(elements);
  const selector = elements.get("history-select")!;
  selector.value = "0";
  selector.dispatch("change");
  timers.shift()!();
  const board = elements.get("board")!;
  assert.equal(
    board.children
      .find((b) => b.attributes.get("aria-label")?.startsWith("e2 "))!
      .attributes.get("aria-label"),
    "e2 weiß Bauer",
  );
  assert.equal(selector.value, "0");
  assert.match(elements.get("history")!.textContent, /e4 .+/);
  elements.get("history-return")!.dispatch("click");
  assert.equal(
    board.children
      .find((b) => b.attributes.get("aria-label")?.startsWith("e4 "))!
      .attributes.get("aria-label"),
    "e4 weiß Bauer",
  );
});

test("compact HUD keeps status, actual move count and pause together", () => {
  assert.match(chess, /class="chess-hud"><span class="pill" id="turn"/);
  assert.match(chess, /class="chess-hud-count" id="move-count"/);
  assert.match(chess, /\.top\{justify-content:flex-start;align-items:flex-start;flex-wrap:wrap/);
  const { elements } = bootChessPage();
  assert.equal(elements.get("move-count")!.textContent, "0 Halbzüge");
  const board = elements.get("board")!;
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e2 "))!.dispatch("click");
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e4 "))!.dispatch("click");
  assert.equal(elements.get("move-count")!.textContent, "1 Halbzug");
  elements.get("pause")!.dispatch("click");
  assert.equal(elements.get("turn")!.textContent, "PAUSIERT");
  assert.ok(board.children.every((b) => b.disabled));
  elements.get("resume")!.dispatch("click");
  assert.equal(elements.get("move-count")!.textContent, "1 Halbzug");
  assert.ok(board.children.every((b) => !b.disabled));
});

test("pause invalidates the queued Mira turn and resumes exactly once", () => {
  const { elements, timers } = bootChessPage();
  const opponent = elements.get("opponent")!;
  opponent.value = "mira";
  opponent.dispatch("change");
  const board = elements.get("board")!;
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e2 "))!.dispatch("click");
  board.children.find((b) => b.attributes.get("aria-label")?.startsWith("e4 "))!.dispatch("click");
  assert.equal(timers.length, 1);
  elements.get("pause")!.dispatch("click");
  timers.shift()!();
  assert.equal(elements.get("move-count")!.textContent, "1 Halbzug");
  elements.get("resume")!.dispatch("click");
  assert.equal(timers.length, 1);
  timers.shift()!();
  assert.equal(elements.get("move-count")!.textContent, "2 Halbzüge");
  assert.equal(timers.length, 0);
});

test("a game goes on where it was left, and every move after that is told", () => {
  type Told = { type: string; moves?: string[]; mode?: string; color?: string; over?: boolean };
  const told: Told[] = [];
  const parent = { postMessage: (message: unknown) => void told.push(message as Told) };
  const { elements, timers, resume } = bootChessPage(parent);
  assert.deepEqual(
    told.map(({ type }) => type),
    ["alo:chess:ready:v1"],
  );
  const moves = ["e2e4", "e7e5", "g1f3"];
  resume({ mode: "mira", color: "w", moves }, {});
  assert.equal(told.length, 1, "only Alo itself may put a game back");
  resume({ mode: "mira", color: "w", moves });
  assert.equal(elements.get("opponent")!.value, "mira");
  assert.deepEqual(plain(told.at(-1)), {
    type: "alo:chess:match:v1",
    mode: "mira",
    color: "w",
    moves,
    over: false,
  });
  timers.shift()!();
  assert.equal(told.at(-1)!.moves!.length, 4, "Mira answers the move that was still open");
  resume({ mode: "local", color: "w", moves: ["a2a3"] });
  assert.equal(told.at(-1)!.moves!.length, 4, "a game that goes on is never replaced");
  elements.get("undo")!.dispatch("click");
  assert.equal(told.at(-1)!.moves!.length, 2);
});

test("an illegal or damaged game is not put on the board", () => {
  for (const match of [
    { mode: "mira", color: "w", moves: ["e2e4", "e2e5"] },
    { mode: "mira", color: "w", moves: "e2e4" },
    { mode: "else", color: "w", moves: ["e2e4"] },
    null,
  ]) {
    const { elements, resume } = bootChessPage({ postMessage() {} });
    resume(match);
    assert.equal(elements.get("history")!.textContent, "Noch keine Züge gespielt.");
    assert.equal(elements.get("opponent")!.value, "local");
  }
});
