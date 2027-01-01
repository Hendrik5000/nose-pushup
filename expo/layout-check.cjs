// Geometry check against the 591 × 1280 reference. Not a device screenshot test.
const assert = require("node:assert/strict");
const scale = 1.5,
  width = 591,
  height = 1280;
const top = 48 + 78 * scale;
const composer = height - (9 * 2 + 48 + 45 + 12 + 18) * scale;
const base = height - 62 * scale;
const land = (base - 48) * 0.56;
const moonY = base - land * 0.55;
const radius = (land * 92) / 600;
for (const [what, value, target] of [
  ["header", 48 + 39 * scale, 106],
  ["sidebar", (13 + 22.5) * scale, 52],
  ["settings", width - (13 + 22.5) * scale, 539],
  ["send", width - (12 + 6 + 45 + 3 + 22.5) * scale, 458],
  ["audio", width - (12 + 6 + 22.5) * scale, 532],
  ["greeting", (composer + top) / 2, 618],
  ["moon center", moonY, 838],
  ["radius", radius, 97.5],
  ["composer", composer, 1068],
  ["dock center", height - 33 * scale, 1231],
]) {
  console.log(what, value.toFixed(1), target);
  assert(Math.abs(value - target) < 3);
}
for (const w of [320, 360, 394, 412, 480]) {
  const tile = (w - 20 - 4 * 3) / 5;
  assert(tile >= 44);
  assert(w - 24 - 12 - 4 * 45 - (w < 360 ? 0 : 12) > 80);
}
