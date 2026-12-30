import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("dark and system dark share the quiet palette without changing light or contrast", () => {
  const studio = read("studio.css");
  const darkTokens = [
    ...studio.matchAll(
      /html:root\[data-theme-mode="(dark|system)"\]:not\(\[data-theme="contrast"\]\) \{([^}]+)\}/g,
    ),
  ];
  const overrideBlocks = darkTokens.filter(([, , properties]) =>
    properties.includes("--alo-ambient-image"),
  );
  assert.deepEqual(
    overrideBlocks.map(([, mode]) => mode),
    ["dark", "system"],
  );
  assert.equal(
    overrideBlocks[0][2].trim().replace(/\s+/g, " "),
    overrideBlocks[1][2].trim().replace(/\s+/g, " "),
  );
  assert.match(
    studio,
    /@media \(prefers-color-scheme: dark\) \{\s+html:root\[data-theme-mode="system"\]/,
  );
  assert.match(studio, /--studio-paper: light-dark\(#f3f5f8, #000\)/);
  assert.match(studio, /--alo-ambient-image: none;/);
});

test("global chrome consumes the tokens while retaining light-mode fallbacks", () => {
  const visual = read("alo-visual-refresh.css");
  const site = read("alo-sitewide-redesign.css");
  assert.equal(
    [...visual.matchAll(/background-image:\s*var\(\s*--alo-ambient-image,\s*radial-gradient/g)]
      .length,
    3,
  );
  assert.equal(
    [...visual.matchAll(/background:\s*var\(\s*--alo-chrome-panel,\s*linear-gradient/g)].length,
    2,
  );
  assert.equal(
    [...site.matchAll(/background:\s*var\(\s*--alo-chrome-panel,\s*linear-gradient/g)].length,
    1,
  );
  // Nexus bubbles take their colour from the chosen theme, without an ambient image.
  assert.match(
    read("components/chat/nexus-chat.css"),
    /\n\.nx-bubble \{[^}]*background: var\(--nx-raised\);/,
  );
});
