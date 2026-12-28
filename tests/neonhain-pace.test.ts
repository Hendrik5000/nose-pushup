import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");

/** Takes the lines from `from` up to `to` out of the game. */
function part(from: string, to: string) {
  const start = html.indexOf(from);
  const end = html.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, `missing: ${from}`);
  return html.slice(start, end);
}

type Pace = { step: number };
const { PACE_STEPS, createPace, keepPace } = vm.runInNewContext(
  `(() => { ${part("const PACE_STEPS", "let pace = createPace()")}; return { PACE_STEPS, createPace, keepPace }; })()`,
) as {
  PACE_STEPS: number[];
  createPace: (step?: number) => Pace;
  keepPace: (pace: Pace, ms: number) => "sharper" | "faster" | "tooslow" | null;
};

/** Drives for a while; `cost` says how long a picture takes at the given share of the size. */
function drive(
  pace: Pace,
  pictures: number,
  cost: (share: number, picture: number) => number,
): (string | null)[] {
  const changes = [];
  for (let i = 0; i < pictures; i++) {
    const change = keepPace(pace, cost(PACE_STEPS[pace.step], i));
    if (change) changes.push(change);
  }
  return changes;
}

test("a fast computer always sees the full sharpness", () => {
  const pace = createPace();
  assert.deepEqual(
    drive(pace, 3000, () => 16.7),
    [],
  );
  assert.equal(pace.step, 0);
  // One hitch, such as a new street being built, changes nothing either.
  assert.deepEqual(
    drive(pace, 3000, (_, i) => (i % 40 === 7 ? 90 : 16.7)),
    [],
  );
});

test("a slower graphics chip gets a smaller picture until it runs smoothly, and keeps it", () => {
  const pace = createPace();
  // 30 ms at full size, most of it for the pixels: that is what a small PC without its own card does.
  const chip = (share: number) => Math.max(16.7, 4 + 26 * share * share);
  drive(pace, 200, chip);
  assert.ok(chip(PACE_STEPS[pace.step]) <= 20.5, `${chip(PACE_STEPS[pace.step])} ms`);
  const settled = pace.step;
  assert.ok(settled < PACE_STEPS.length - 1, "not smaller than it has to be");
  // It tries the sharper picture now and then, less and less often, instead of flickering.
  const early = drive(pace, 6000, chip).length;
  const late = drive(pace, 6000, chip).length;
  assert.ok(late <= early && late <= 4, `${early} then ${late} changes in 100 seconds`);
});

test("the sharpness comes back when the street gets emptier", () => {
  const pace = createPace();
  drive(pace, 400, (share) => 6 + 40 * share * share);
  assert.ok(pace.step > 0);
  drive(pace, 6000, () => 16.7);
  assert.equal(pace.step, 0);
});

test("a picture that does not get faster by being smaller is not made blurry for nothing", () => {
  const pace = createPace();
  drive(pace, 3000, () => 30);
  assert.ok(pace.step <= 1, `step ${pace.step}`);
});

test("only a device that crawls at the smallest size is given simpler graphics", () => {
  const slow = createPace();
  assert.ok(!drive(slow, 2000, (share) => 20 + 24 * share * share).includes("tooslow"));
  const crawling = createPace();
  const changes = drive(crawling, 400, (share) => 40 + 160 * share * share);
  assert.ok(changes.includes("tooslow"));
  assert.equal(changes[0], "faster");
});

test("pauses and hidden tabs are no picture times", () => {
  const pace = createPace();
  assert.deepEqual(
    drive(pace, 200, (_, i) => (i % 3 === 0 ? 60_000 : 16.7)),
    [],
  );
  assert.equal(pace.step, 0);
});

test("the town floor is split into squares without losing or changing a triangle", () => {
  const FLOATS = 10;
  const { groundCells } = vm.runInNewContext(
    `(() => { const VERTEX_FLOATS = ${FLOATS}; ${part("const GROUND_CELL", "const cityMesh =")}; return { groundCells }; })()`,
    { Float32Array, Map, Math },
  ) as {
    groundCells: (v: Float32Array) => {
      vertices: Float32Array;
      cells: { first: number; count: number; bounds: { lo: number[]; hi: number[] } }[];
    };
  };
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const input = new Float32Array(900 * 3 * FLOATS).map(() => random() * 600 - 300);
  const { vertices, cells } = groundCells(input);

  const triangles = (v: Float32Array) =>
    Array.from({ length: v.length / FLOATS / 3 }, (_, i) =>
      v.slice(i * 3 * FLOATS, (i + 1) * 3 * FLOATS).join(","),
    ).sort();
  assert.deepEqual(triangles(vertices), triangles(input));

  let next = 0;
  for (const { first, count, bounds } of cells) {
    assert.equal(first, next, "the squares lie one behind the other");
    assert.equal(count % 3, 0);
    next += count;
    for (let i = first; i < first + count; i++)
      for (let axis = 0; axis < 3; axis++) {
        const value = vertices[i * FLOATS + axis];
        assert.ok(value >= bounds.lo[axis] && value <= bounds.hi[axis], "inside its square");
      }
  }
  assert.equal(next * FLOATS, vertices.length);
});

test("what stands near is painted first, so that it hides the rest before that costs time", () => {
  const { nearestFirst } = vm.runInNewContext(
    `(() => { ${part("function boxGap(", "// Thin bent rails")}; return { nearestFirst }; })()`,
  ) as {
    nearestFirst: <T>(items: T[], x: number, z: number) => T[];
  };
  const box = (name: string, x: number, z: number, half = 5) => ({
    name,
    bounds: { lo: [x - half, 0, z - half], hi: [x + half, 9, z + half] },
  });
  const order = nearestFirst([box("far", 90, 0), box("here", 1, 2), box("wide", 60, 0, 40)], 0, 0);
  assert.deepEqual(
    Array.from(order, ({ name }) => name),
    ["here", "wide", "far"],
  );
});

type Made = { source: string };
/** A graphics driver that refuses programs or takes its time with them. */
function driver(refuses: (source: string) => boolean, looksUntilDone = 2) {
  const warnings: unknown[] = [];
  const used: Made[] = [];
  const looks = new Map<Made, number>();
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    LINK_STATUS: 3,
    createProgram: (): Made => ({ source: "" }),
    createShader: () => ({ source: "" }),
    shaderSource: (shader: Made, source: string) => (shader.source = source),
    compileShader() {},
    attachShader: (made: Made, shader: Made) => (made.source = shader.source),
    bindAttribLocation() {},
    linkProgram() {},
    getShaderInfoLog: () => "",
    getProgramInfoLog: () => "",
    deleteShader() {},
    deleteProgram() {},
    getProgramParameter(made: Made, what: number) {
      if (what === 3) return !refuses(made.source);
      looks.set(made, (looks.get(made) ?? 0) + 1);
      return looks.get(made)! > looksUntilDone;
    },
  };
  const game = vm.runInNewContext(
    `(() => { let program = null, plainProgram = null, fullProgram = null;
      const createNoiseSheet = () => {}, adoptProgram = (next) => { program = next; used.push(next); };
      ${part("function makeProgram(", "function createNoiseSheet(")}
      ${part("function rebuildMainProgram(", "function adoptProgram(")}
      return { rebuildMainProgram, refineProgram, finishFullProgram }; })()`,
    {
      gl,
      used,
      VERT_SRC: "vertex",
      PLAIN_FRAG_SRC: "short",
      FRAG_SRC: "full",
      parallelShaders: { COMPLETION_STATUS_KHR: 4 },
      console: { warn: (...parts: unknown[]) => warnings.push(parts) },
    },
  ) as {
    rebuildMainProgram: () => void;
    refineProgram: () => void;
    finishFullProgram: () => boolean;
  };
  return { game, warnings, shown: () => used.map(({ source }) => source) };
}

test("a picture is there with the short program while the driver still works on the full one", () => {
  const { game, shown } = driver(() => false);
  game.rebuildMainProgram();
  assert.deepEqual(shown(), ["short"]);
  assert.deepEqual([game.finishFullProgram(), game.finishFullProgram()], [false, false]);
  assert.equal(game.finishFullProgram(), true);
  assert.deepEqual(shown(), ["short", "full"]);
  assert.equal(game.finishFullProgram(), false);
});

test("a driver that refuses the full program keeps the short one instead of a black screen", () => {
  const { game, shown, warnings } = driver((source) => source === "full", 0);
  game.rebuildMainProgram();
  assert.equal(game.finishFullProgram(), false);
  assert.deepEqual(shown(), ["short"]);
  assert.equal(warnings.length, 1);
});

test("when no program works, the game says so instead of staying black", () => {
  const { game } = driver(() => true);
  assert.throws(() => game.rebuildMainProgram(), /Die Grafik lässt sich auf diesem Gerät nicht/);
  assert.match(html, /Die Grafik lässt sich auf diesem Gerät nicht starten\./);
});
