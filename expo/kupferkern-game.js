// Native platform-neutral puzzle rules, ported from the web Kupferkern game.
const DELTAS = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
const OPPOSITE = { N: "S", E: "W", S: "N", W: "E" };
const PORT_COORDINATES = { N: [24, 4], E: [44, 24], S: [24, 44], W: [4, 24] };
const PORTS = {
  straight: [
    ["N", "S"],
    ["E", "W"],
    ["N", "S"],
    ["E", "W"],
  ],
  elbow: [
    ["N", "E"],
    ["E", "S"],
    ["S", "W"],
    ["W", "N"],
  ],
  tee: [
    ["N", "E", "S"],
    ["E", "S", "W"],
    ["S", "W", "N"],
    ["W", "N", "E"],
  ],
  cross: [
    ["N", "E", "S", "W"],
    ["N", "E", "S", "W"],
    ["N", "E", "S", "W"],
    ["N", "E", "S", "W"],
  ],
};
const KIND_NAMES = {
  straight: "Gerade Leitung",
  elbow: "Eckleitung",
  tee: "Abzweig",
  cross: "Kreuzung",
};

// Every chapter brings one new idea. The puzzles are drawn from fixed numbers, so level 27 is
// the same puzzle for everybody and on every visit.
const CHAPTERS = [
  {
    name: "Erste Funken",
    note: "Drehe die Leitungen, bis der Strom den Kern erreicht.",
    cols: 5,
    rows: 5,
    path: [5, 13],
    decoys: [0, 4],
    cores: [1, 1],
    fixed: [0, 0],
  },
  {
    name: "Falsche Fährten",
    note: "Nicht jedes Teil gehört zum Weg.",
    cols: 6,
    rows: 6,
    path: [9, 18],
    decoys: [6, 14],
    cores: [1, 1],
    fixed: [0, 0],
  },
  {
    name: "Abzweige",
    note: "Jetzt brauchen mehrere Kerne Strom.",
    cols: 6,
    rows: 6,
    path: [8, 14],
    decoys: [4, 9],
    cores: [2, 3],
    fixed: [0, 0],
  },
  {
    name: "Festgeschraubt",
    note: "Teile mit Schraube lassen sich nicht drehen.",
    cols: 6,
    rows: 7,
    path: [12, 18],
    decoys: [5, 12],
    cores: [2, 3],
    fixed: [2, 5],
  },
  {
    name: "Kupferstadt",
    note: "Das ganze Feld ist voll. Finde das Netz.",
    cols: 6,
    rows: 7,
    path: [14, 20],
    decoys: [42, 42],
    cores: [3, 4],
    fixed: [1, 4],
  },
];
const CHAPTER_SIZE = 12;
const STAGE_COUNT = CHAPTERS.length * CHAPTER_SIZE;
/** This many unsolved puzzles stay open, so one hard puzzle never blocks the way. */
const OPEN_AHEAD = 3;
const HINT_COST = 3;
const FIRST_PATHS = [
  [
    [1, 2],
    [1, 1],
    [2, 1],
    [3, 1],
    [3, 2],
  ],
  [
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 4],
    [3, 4],
    [3, 3],
    [3, 2],
  ],
  [
    [1, 2],
    [1, 1],
    [1, 0],
    [2, 0],
    [3, 0],
    [3, 1],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 3],
    [3, 2],
  ],
];

const stageCache = [];
function getPiecePorts(piece) {
  return PORTS[piece.kind][((piece.rotation % 4) + 4) % 4];
}

function samePorts(piece, rotation) {
  return (
    [...getPiecePorts(piece)].sort().join() ===
    [...getPiecePorts({ ...piece, rotation })].sort().join()
  );
}

/** Quarter turns until the piece lies as in the drawn solution. */
function turnsLeft(piece) {
  let turns = 0;
  while (!samePorts({ ...piece, rotation: piece.rotation + turns }, piece.solution)) turns += 1;
  return turns;
}

function direction(from, to) {
  return Object.keys(DELTAS).find(
    (key) => DELTAS[key].x === to[0] - from[0] && DELTAS[key].y === to[1] - from[1],
  );
}

function pieceFor(ports) {
  const wanted = [...ports].sort().join();
  for (const kind of Object.keys(PORTS))
    for (let rotation = 0; rotation < 4; rotation += 1)
      if ([...PORTS[kind][rotation]].sort().join() === wanted) return { kind, solution: rotation };
  throw new Error("Ungültiger Rätselpfad");
}

/** Small fixed sequence of numbers (mulberry32). */
function numbers(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const below = (count) => Math.floor(next() * count);
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = below(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  return { below, shuffle };
}

function neighbors([x, y], cols, rows, taken) {
  return Object.values(DELTAS)
    .map((delta) => [x + delta.x, y + delta.y])
    .filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows && !taken.has(`${a},${b}`));
}

/** A way of the wanted length that never crosses itself; the search gives up early and starts anew. */
function findPath(start, end, length, cols, rows, blocked, random) {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const taken = new Set([...blocked, start.join()]);
    const path = [start];
    while (path.length < length) {
      const [x, y] = path[path.length - 1];
      if (x === end[0] && y === end[1]) break;
      const left = length - path.length;
      const options = random
        .shuffle(neighbors([x, y], cols, rows, taken))
        .filter(
          ([a, b]) =>
            Math.abs(a - end[0]) + Math.abs(b - end[1]) <= left - 1 &&
            (left === 1 || a !== end[0] || b !== end[1]),
        );
      if (!options.length) break;
      path.push(options[0]);
      taken.add(options[0].join());
    }
    const last = path[path.length - 1];
    if (path.length === length && last[0] === end[0] && last[1] === end[1]) return path;
  }
  return null;
}

function assemble({ cols, rows, source, cores, links, decoys, fixedCount, random }) {
  const pieces = [];
  for (const [key, ports] of links) {
    const [x, y] = key.split(",").map(Number);
    const { kind, solution } = pieceFor(ports);
    pieces.push({
      id: `p${key}`,
      x,
      y,
      kind,
      solution,
      wired: true,
      fixed: false,
      rotation: solution,
    });
  }
  const loose = pieces.filter((piece) => piece.kind !== "cross");
  random.shuffle(loose).forEach((piece, index) => {
    if (index < fixedCount) piece.fixed = true;
    else
      piece.rotation =
        (piece.solution + 1 + (piece.kind === "straight" ? 2 * random.below(2) : random.below(3))) %
        4;
  });
  for (const [x, y, kind] of decoys)
    pieces.push({
      id: `p${x},${y}`,
      x,
      y,
      kind,
      solution: 0,
      wired: false,
      fixed: false,
      rotation: random.below(4),
    });
  return {
    cols,
    rows,
    source,
    cores,
    pieces,
    par: pieces.reduce((sum, piece) => sum + (piece.wired ? turnsLeft(piece) : 0), 0),
  };
}

function linkPath(links, route) {
  for (let i = 1; i < route.length - 1; i += 1) {
    const key = route[i].join();
    const ports = links.get(key) ?? new Set();
    ports.add(direction(route[i], route[i - 1]));
    ports.add(direction(route[i], route[i + 1]));
    links.set(key, ports);
  }
}

function tryStage(index, seed) {
  const random = numbers(seed);
  const chapter = CHAPTERS[Math.floor(index / CHAPTER_SIZE)];
  const share = (index % CHAPTER_SIZE) / (CHAPTER_SIZE - 1);
  const between = ([from, to]) => Math.round(from + (to - from) * share);
  const { cols, rows } = chapter;
  const source = { x: 0, y: index < FIRST_PATHS.length ? 2 : random.below(rows), port: "E" };
  const main = { x: cols - 1, y: index < FIRST_PATHS.length ? 2 : random.below(rows), port: "W" };
  const links = new Map();
  const start = [1, source.y],
    end = [cols - 2, main.y];
  const blocked = new Set([`${source.x},${source.y}`, `${main.x},${main.y}`]);
  let path = FIRST_PATHS[index];
  if (!path) {
    // On a chessboard every way between two fields has the same parity.
    let length = between(chapter.path);
    if ((length - 1 - Math.abs(start[0] - end[0]) - Math.abs(start[1] - end[1])) % 2) length += 1;
    path = findPath(start, end, length, cols, rows, blocked, random);
    if (!path) return null;
  }
  linkPath(links, [[source.x, source.y], ...path, [main.x, main.y]]);
  for (const key of links.keys()) blocked.add(key);
  const cores = [main];
  while (cores.length < between(chapter.cores)) {
    const from = random
      .shuffle([...links.keys()].filter((key) => links.get(key).size < 4))
      .map((key) => key.split(",").map(Number));
    let branch = null;
    for (const spot of from) {
      const way = [spot];
      const taken = new Set(blocked);
      const wanted = 3 + random.below(3);
      while (way.length < wanted) {
        const options = random.shuffle(neighbors(way[way.length - 1], cols, rows, taken));
        if (!options.length) break;
        way.push(options[0]);
        taken.add(options[0].join());
      }
      if (way.length >= 3) {
        branch = way;
        break;
      }
    }
    if (!branch) return null;
    const core = branch[branch.length - 1];
    links.get(branch[0].join()).add(direction(branch[0], branch[1]));
    linkPath(links, branch);
    for (const spot of branch) blocked.add(spot.join());
    cores.push({ x: core[0], y: core[1], port: direction(core, branch[branch.length - 2]) });
  }
  const free = [];
  for (let y = 0; y < rows; y += 1)
    for (let x = 0; x < cols; x += 1) if (!blocked.has(`${x},${y}`)) free.push([x, y]);
  const kinds = cores.length > 1 ? ["elbow", "straight", "tee"] : ["elbow", "straight"];
  const decoys =
    index < FIRST_PATHS.length
      ? []
      : random
          .shuffle(free)
          .slice(0, between(chapter.decoys))
          .map(([x, y]) => [x, y, kinds[random.below(kinds.length)]]);
  const result = assemble({
    cols,
    rows,
    source,
    cores,
    links,
    decoys,
    fixedCount: between(chapter.fixed),
    random,
  });
  return tracePower(result, result.pieces).powered ? null : result;
}

function getStage(index) {
  if (stageCache[index]) return stageCache[index];
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const found = tryStage(index, 7919 * (index + 1) + 104729 * attempt);
    if (found) return (stageCache[index] = found);
  }
  throw new Error("Rätsel ließ sich nicht aufbauen");
}

function tracePower(board, current) {
  const byPosition = new Map(current.map((piece) => [`${piece.x},${piece.y}`, piece]));
  const cores = new Map(board.cores.map((core) => [`${core.x},${core.y}`, core]));
  const visited = new Set([`${board.source.x},${board.source.y}`]);
  const queue = [{ x: board.source.x, y: board.source.y, ports: [board.source.port] }];
  while (queue.length) {
    const spot = queue.shift();
    for (const port of spot.ports) {
      const x = spot.x + DELTAS[port].x,
        y = spot.y + DELTAS[port].y,
        key = `${x},${y}`;
      if (visited.has(key)) continue;
      if (cores.has(key)) {
        if (cores.get(key).port === OPPOSITE[port]) visited.add(key);
        continue;
      }
      const neighbor = byPosition.get(key);
      if (!neighbor || !getPiecePorts(neighbor).includes(OPPOSITE[port])) continue;
      visited.add(key);
      queue.push({ x, y, ports: getPiecePorts(neighbor) });
    }
  }
  const lit = board.cores.filter((core) => visited.has(`${core.x},${core.y}`)).length;
  return { visited, lit, powered: lit === board.cores.length };
}

function starsFor(stage, count) {
  return count <= stage.par ? 3 : count <= Math.ceil(stage.par * 1.6) ? 2 : 1;
}

function isOpen(solved, index) {
  let ahead = 0;
  for (let i = 0; i < index; i += 1) if (!solved[i]) ahead += 1;
  return ahead < OPEN_AHEAD;
}

export {
  CHAPTERS,
  CHAPTER_SIZE,
  STAGE_COUNT,
  HINT_COST,
  PORT_COORDINATES,
  KIND_NAMES,
  getStage,
  getPiecePorts,
  turnsLeft,
  tracePower,
  starsFor,
  isOpen,
  DELTAS,
};

export function validProgress(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([index, stars]) =>
        /^(0|[1-9]\d?)$/.test(index) && Number(index) < STAGE_COUNT && [1, 2, 3].includes(stars),
    )
  );
}
export function firstUnsolved(solved) {
  let index = 0;
  while (index < STAGE_COUNT - 1 && solved[index]) index++;
  return index;
}
export function startPuzzle(index) {
  if (!Number.isInteger(index) || index < 0 || index >= STAGE_COUNT)
    throw Error("Ungültiges Rätsel");
  return {
    index,
    pieces: getStage(index).pieces.map((piece) => ({ ...piece })),
    moves: 0,
    history: [],
  };
}
export function turnPuzzle(state, id, hint = false) {
  const stage = getStage(state.index);
  if (tracePower(stage, state.pieces).powered) return state;
  const piece = state.pieces.find((p) => p.id === id);
  if (!piece || piece.fixed || (hint && (!piece.wired || !turnsLeft(piece)))) return state;
  const cost = hint ? HINT_COST : 1;
  return {
    ...state,
    moves: state.moves + cost,
    history: [...state.history, { id, rotation: piece.rotation, cost }],
    pieces: state.pieces.map((p) =>
      p.id === id ? { ...p, rotation: (p.rotation + (hint ? turnsLeft(p) : 1)) % 4 } : p,
    ),
  };
}
export function undoPuzzle(state) {
  if (!state.history.length || tracePower(getStage(state.index), state.pieces).powered)
    return state;
  const last = state.history[state.history.length - 1];
  return {
    ...state,
    moves: state.moves - last.cost,
    history: state.history.slice(0, -1),
    pieces: state.pieces.map((p) => (p.id === last.id ? { ...p, rotation: last.rotation } : p)),
  };
}
export function hintPuzzle(state) {
  const { visited, powered } = tracePower(getStage(state.index), state.pieces);
  if (powered) return state;
  const wrong = state.pieces.filter((piece) => piece.wired && !piece.fixed && turnsLeft(piece));
  const near = (piece) =>
    Object.values(DELTAS).some((delta) => visited.has(`${piece.x + delta.x},${piece.y + delta.y}`));
  const next =
    wrong.find((piece) => visited.has(`${piece.x},${piece.y}`)) ?? wrong.find(near) ?? wrong[0];
  return next ? turnPuzzle(state, next.id, true) : state;
}
export function recordStars(progress, state) {
  const stage = getStage(state.index);
  if (!tracePower(stage, state.pieces).powered) return progress;
  const stars = starsFor(stage, state.moves);
  return stars > (progress[state.index] ?? 0) ? { ...progress, [state.index]: stars } : progress;
}
