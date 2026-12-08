import assert from "node:assert/strict";
import { test } from "node:test";
import { withAuthenticatedGameAccess } from "../src/lib/private-game-policy";

test("a verified Supabase session, including a guest session, can load game content", async () => {
  for (const anonymousClaim of [false, true, "true"]) {
    let documentLoads = 0;
    const document = await withAuthenticatedGameAccess(anonymousClaim, () => {
      documentLoads += 1;
      return "private-game-html";
    });
    assert.equal(document, "private-game-html");
    assert.equal(documentLoads, 1);
  }
});

test("regular and guest sessions can load every registered game without an Admin-role check", async () => {
  const loadedGames: string[] = [];
  for (const game of ["grid-defense", "kupferkern", "neon-starfighter", "chess"]) {
    for (const anonymousClaim of [false, true]) {
      const document = await withAuthenticatedGameAccess(anonymousClaim, () => {
        loadedGames.push(game);
        return `${game}-html`;
      });
      assert.equal(document, `${game}-html`);
    }
  }
  assert.equal(loadedGames.length, 8);
});
