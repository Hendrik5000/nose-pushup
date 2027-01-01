import { foreground, surface, lightStyle, night, morning } from "./palette.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
function luminance(hex) {
  const values = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
for (const ink of [
  "white",
  "#bbb",
  "#badcff",
  "#ff6969",
  "#fafafa",
  "#ccc",
  "#aaa",
  "#acacac",
  "#00a888",
  "#f29a58",
]) {
  for (const bg of [
    "#000",
    "#191a20",
    "#181818",
    "#202023",
    "#222222",
    "#223d58",
    "#344451",
    "#242424",
  ]) {
    const ratio = (luminance(surface(bg)) + 0.05) / (luminance(foreground(ink)) + 0.05);
    assert(ratio >= 4.5, ink + " on " + bg + " " + ratio);
  }
}
const style = Object.freeze({ backgroundColor: "#222222", color: "white", fontSize: 16 });
assert.deepEqual(lightStyle([null, style]), [
  null,
  { backgroundColor: "#f1f1f1", color: "#161616", fontSize: 16 },
]);
assert.equal(style.color, "white");
assert.equal(surface("#ffffff12"), "#00000012");
assert.equal(surface("#0009"), "#0009");
assert.equal(foreground("transparent"), "transparent");
if (existsSync("../src/alo-horizon.css")) {
  const source = readFileSync("../src/alo-horizon.css", "utf8");
  for (const layer of ["far", "mid", "near", "ground", "disc"]) {
    assert(
      source.includes(
        "--horizon-" + layer + ": light-dark(" + morning[layer] + ", " + night[layer] + ")",
      ),
    );
  }
  for (const sky of [morning, night])
    for (const color of sky.sky.slice(1)) assert(source.includes(color));
}
console.log("80 light theme contrast pairs, original horizon colors and immutable styles passed");
