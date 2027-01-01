// Bake the night layer of src/components/alo/AloFog.tsx for native compositing.
const { PNG } = require("pngjs"),
  fs = require("node:fs");
const fract = (x) => x - Math.floor(x);
function hash(x, y) {
  x = fract(x * 123.34);
  y = fract(y * 456.21);
  const d = x * (x + 45.32) + y * (y + 45.32);
  return fract(fract(x + d) * fract(y + d));
}
const mix = (x, y, t) => x + (y - x) * t;
const smooth = (x) => x * x * (3 - 2 * x);
const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(fract(x)),
    v = smooth(fract(y));
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
function fbm(x, y) {
  let a = 0.5,
    s = 0;
  [x, y] = [0.8 * x - 0.6 * y + 5.3, 0.6 * x + 0.8 * y + 5.3];
  for (let i = 0; i < 4; i++) {
    s += a * noise(x, y);
    a *= 0.5;
    [x, y] = [1.6 * x - 1.2 * y, 1.2 * x + 1.6 * y];
  }
  return s;
}
const width = 224,
  height = 320;
for (const [k, t] of [0.12, 0.42].entries()) {
  const png = new PNG({ width, height });
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const y = (j / height) * 1.5,
        x = (i / height) * 1.5;
      const a = fbm(x * 1.3 + t, y * 1.3 - t * 0.6),
        b = fbm(x * 1.3 - t * 0.8 + 7, y * 1.3 + t + 7);
      const d = fbm(x * 1.9 + a * 1.7 + t * 1.6, y * 1.9 + b * 1.7 - t * 1.1),
        v = j / height;
      const alpha =
        0.65 * step(0.62, 1.04, v + (d - 0.5) * 0.4) +
        0.5 * step(0.42, 0.72, d) * step(0.42, 0.64, v) * step(0.98, 0.72, v);
      png.data.set(
        [0.05 + 0.319 * d, 0.09 + 0.396 * d, 0.17 + 0.473 * d, Math.min(1, alpha)].map((c) =>
          Math.round(c * 255),
        ),
        4 * (j * width + i),
      );
    }
  fs.writeFileSync("mist" + k + ".png", PNG.sync.write(png));
}
