import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");

function source(from: string, to: string) {
  const start = html.indexOf(from),
    end = html.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, `missing section: ${from}`);
  return html.slice(start, end);
}

test("matrix uploads preserve Float32 values and reuse one buffer", () => {
  const uploads: { location: string; values: number[]; buffer: Float32Array }[] = [];
  const ctx = vm.createContext({
    gl: {
      uniformMatrix4fv(location: string, transpose: boolean, buffer: Float32Array) {
        assert.equal(transpose, false);
        uploads.push({ location, values: Array.from(buffer), buffer });
      },
    },
  });
  vm.runInContext(
    source("const matrixUpload =", "function placeModel") + "\n globalThis.upload = uploadMatrix;",
    ctx,
  );
  const a = Array.from({ length: 16 }, (_, i) => Math.sin(i) * 1234.56789);
  const b = Array.from({ length: 16 }, (_, i) => i * -0.1234567);
  ctx.upload("uModel", a);
  ctx.upload("uView", b);
  assert.deepEqual(uploads[0].values, Array.from(new Float32Array(a)));
  assert.deepEqual(uploads[1].values, Array.from(new Float32Array(b)));
  assert.strictEqual(uploads[0].buffer, uploads[1].buffer);
  assert.match(html, /uploadMatrix\(uniforms\.uModel, model\)/);
  assert.match(html, /uploadMatrix\(uniforms\.uProj, proj\)/);
});

test("static vegetation bounds reuse identical clip extents, without reducing distance or density", () => {
  let bendCalls = 0;
  const ctx = vm.createContext({
    GREEN_TILE: 8,
    bendPoint(x: number, z: number) {
      bendCalls++;
      return [x + Math.sin(z), z + Math.cos(x)];
    },
  });
  const boundSource = source("const bentBounds = new WeakMap();", "const bentPlace =");
  const greenSource = source("function greenTileBounds(", "let greenery;");
  vm.runInContext(
    boundSource +
      greenSource +
      "\n globalThis.tile = greenTileBounds; globalThis.tree = greenTreeBounds; globalThis.seen = seenBounds;",
    ctx,
  );
  const tile = ctx.tile(-4, 8);
  assert.deepEqual(JSON.parse(JSON.stringify(tile)), {
    lo: [-32.6, -3, 63.4],
    hi: [-23.4, 40, 72.6],
  });
  const firstTile = ctx.seen(tile);
  const firstCost = bendCalls;
  assert.ok(firstCost > 0);
  for (let frame = 0; frame < 60; frame++) assert.strictEqual(ctx.seen(tile), firstTile);
  assert.equal(bendCalls, firstCost);
  const cache = new WeakMap(),
    tree = [12, 0.4, -7, 2.5, 0.1];
  const bounds = ctx.tree(tree, cache);
  assert.deepEqual(JSON.parse(JSON.stringify(bounds)), {
    lo: [9.5, 0.4, -9.5],
    hi: [14.5, 6.4, -4.5],
  });
  const prior = ctx.seen(bounds);
  const cost = bendCalls;
  for (let frame = 0; frame < 60; frame++)
    assert.strictEqual(ctx.seen(ctx.tree(tree, cache)), prior);
  assert.equal(bendCalls, cost);
  assert.notStrictEqual(ctx.tree([...tree], cache), bounds);
  assert.match(html, /bounds: greenTileBounds\(tx, tz\)/);
  assert.match(html, /blockVisible\(seenBounds\(found\.bounds\), clip\)/);
  assert.match(html, /blockVisible\(seenBounds\(greenTreeBounds\(tree, treeBounds\)\), clip\)/);
});

test("coastline cache preserves every point and colour across map redraws", () => {
  const sides = [
    { from: -80, to: 65, peak: 12, edge: 30 },
    { from: 6, to: 130, peak: 5, edge: -81 },
  ];
  let cost = 0;
  const coastPoint = (side: (typeof sides)[number], t: number, u: number) => [
    t,
    u * side.peak,
    side.edge + Math.sin(t) * u,
  ];
  const bendSpot = (p: number[]) => [p[0] + Math.sin(p[2]), p[1], p[2] + Math.cos(p[0])];
  const reference = sides.map((side) => {
    const segments = Math.max(1, Math.ceil((side.to - side.from) / 12));
    const points = [bendSpot(coastPoint(side, side.from, 0))];
    for (let i = 0; i <= segments; i++)
      points.push(
        bendSpot(coastPoint(side, side.from + ((side.to - side.from) * i) / segments, 0.94)),
      );
    points.push(bendSpot(coastPoint(side, side.to, 0)));
    return { color: side.peak > 9 ? "#72835b" : "#b9a585", points };
  });
  const ctx = vm.createContext({
    NATURAL_COAST: sides,
    coastPoint,
    bendSpot(p: number[]) {
      cost++;
      return bendSpot(p);
    },
  });
  vm.runInContext(
    source("let minimapCoastPaths;", "function drawWorldMap(") +
      "\n globalThis.paths = getMinimapCoastPaths;",
    ctx,
  );
  const first = ctx.paths();
  assert.deepEqual(JSON.parse(JSON.stringify(first)), reference);
  const firstCost = cost;
  for (let frame = 0; frame < 60; frame++) assert.strictEqual(ctx.paths(), first);
  assert.equal(cost, firstCost);
  assert.match(html, /for \(const \{ color, points \} of getMinimapCoastPaths\(\)\)/);
  assert.match(html, /ctx\.lineTo\(toMap\(points\[i\]\[0\]\), toMapZ\(points\[i\]\[2\]\)\)/);
});

test("fresh static mesh geometry transfers ownership without another full copy", () => {
  const uploads: number[][] = [];
  const ctx = vm.createContext({
    Float32Array,
    gl: {},
    graphicsGeneration: 7,
    VERTEX_FLOATS: 10,
    uploadMeshVertices(v: Float32Array) {
      uploads.push(Array.from(v));
      return {};
    },
  });
  vm.runInContext(
    source("function makeBuffer(", "const cityMesh =") + "\n globalThis.mesh = makeBuffer;",
    ctx,
  );
  const exact = Float32Array.from({ length: 60 }, (_, i) => Math.sin(i) * 28);
  const own = ctx.mesh(exact, true);
  assert.strictEqual(own.vertices, exact);
  assert.deepEqual(uploads[0], Array.from(exact));
  assert.equal(own.count, 6);
  assert.equal(own.generation, 7);
  const ordinary = ctx.mesh(exact);
  const callback = ctx.mesh(exact, 1);
  const partial = ctx.mesh(exact.subarray(10, 30), true);
  assert.notStrictEqual(ordinary.vertices, exact);
  assert.notStrictEqual(callback.vertices, exact);
  assert.notStrictEqual(partial.vertices.buffer, exact.buffer);
  exact[10] = 1234;
  assert.notEqual(ordinary.vertices[10], 1234);
  assert.notEqual(callback.vertices[10], 1234);
  assert.notEqual(partial.vertices[0], 1234);
  // The town floor is sorted into squares first; that fresh array is handed over just the same.
  assert.match(html, /groundCells\(fitBend\(new Float32Array\(city\.arrays\), 9, 0\.16\)\)/);
  assert.match(html, /makeBuffer\(vertices, true\), \{ fitted: true, cells \}/);
});
