import test from "node:test";
import assert from "node:assert/strict";
import { inspectIconScreenshot } from "./browser/icon-contrast";

// Exact previous algorithm retained here as a regression oracle, not skipped
// coverage. It used string keys and a stable descending frequency sort.
function oldContrast(pixels: number[]) {
  const luminance = (color: string) => {
    const [red, green, blue] = color.split(",").map((part) => {
      const value = Number(part) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const colors = new Map<string, number>();
  for (let index = 0; index < pixels.length; index += 4) {
    const color = pixels.slice(index, index + 3).join();
    colors.set(color, (colors.get(color) ?? 0) + 1);
  }
  const ground = luminance([...colors].sort((a, b) => b[1] - a[1])[0][0]);
  const contrasts = [...colors.keys()].map((color) => {
    const ink = luminance(color);
    return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
  });
  return Math.max(...contrasts);
}

test("packed RGB analysis reproduces the previous contrast numbers exactly, including frequency ties and alpha", async () => {
  const samples = [
    [0, 0, 0, 255],
    [0, 0, 0, 0, 255, 255, 255, 255],
    [40, 100, 160, 255, 100, 100, 100, 255, 40, 100, 160, 0, 100, 100, 100, 0],
    [0, 0, 0, 255, 1, 1, 1, 255, 255, 255, 255, 255, 1, 1, 1, 255],
  ];
  let seed = 391479;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  };
  for (let sample = 0; sample < 200; sample++) {
    // Includes both repeated palette colors (typical antialiased icons) and
    // many unique colors/alpha values, different pixel counts and tie cases.
    const palette = Array.from({ length: 1 + (sample % 50) }, () => [random(), random(), random()]);
    const pixels: number[] = [];
    for (let i = 0; i < 1 + sample * 3; i++)
      pixels.push(...palette[random() % palette.length], random());
    samples.push(pixels);
  }
  const actual = await inspectIconScreenshot({ samples });
  assert.deepEqual(actual.sampleContrasts, samples.map(oldContrast));
  assert.deepEqual(actual.findings, []);
  await assert.rejects(inspectIconScreenshot({ samples: [[]] }), /Invalid icon pixel buffer/);
});
