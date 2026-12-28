import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseGamesSearch, PRIVATE_GAME_IDS } from "../src/lib/private-game-policy";

const read = (path: string) => readFileSync(`src/${path}`, "utf8");

/** Files that every signed-in page loads before it can appear. */
const START = [
  "routes/_authenticated/route.tsx",
  "components/alo/AloMobileShell.tsx",
  "components/calls/CallProvider.tsx",
  "components/postfach/PostfachProvider.tsx",
  "components/TopNav.tsx",
  "components/ui/sidebar.tsx",
];

test("parts that only appear after a tap are not part of every start", () => {
  for (const file of START) {
    assert.doesNotMatch(
      read(file),
      /^import (?!type)[^;]*from "@\/components\/(?:alo\/AloWorkspace|tutorial\/TutorialOverlay|ui\/tooltip)";/m,
      file,
    );
  }
});

test("Mira's settings and tools are fetched after the chat", () => {
  const page = read("components/mira/SuperAiPage.tsx");
  const parts = read("components/mira/mira-page-parts.ts");
  const names = [...parts.matchAll(/export const (Mira\w+) = lazyPart/g)].map((match) => match[1]!);
  assert.ok(names.length >= 7, names.join(", "));
  for (const name of names) {
    assert.doesNotMatch(page, new RegExp(`from "@/components/(?:mira|alo)/${name}"`), name);
    assert.match(parts, new RegExp(`MIRA_PAGE_PARTS = \\[[^\\]]*\\b${name}\\b`), name);
  }
  assert.match(page, /useWarmParts\(MIRA_PAGE_PARTS\)/);
  assert.doesNotMatch(page, /from "@\/components\/marketplace\/MarketplaceManifestView"/);
});

test("the games address needs no schema library and forgives unknown games", () => {
  assert.doesNotMatch(read("routes/_authenticated/games.tsx"), /from "zod"/);
  for (const game of PRIVATE_GAME_IDS) assert.deepEqual(parseGamesSearch({ game }), { game });
  for (const game of [undefined, "", "tetris", 3, ["chess"], null])
    assert.deepEqual(parseGamesSearch({ game, other: 1 }), { game: undefined });
});
