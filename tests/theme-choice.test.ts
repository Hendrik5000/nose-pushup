import assert from "node:assert/strict";
import test from "node:test";
import {
  createThemeChoiceState,
  saveVerifiedTheme,
  THEME_CHOICE_KEY,
  type ThemeChoice,
} from "../src/lib/theme-choice-state";
import type { ThemeId } from "../src/lib/theme";

function fixture(write: (choice: ThemeChoice) => Promise<boolean>) {
  const values = new Map<string, string>();
  let applied: ThemeId | undefined;
  const state = createThemeChoiceState({
    storage: () => ({
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
      removeItem: (key) => {
        values.delete(key);
      },
    }),
    isTheme: (theme): theme is ThemeId => ["ember", "forest", "aqua"].includes(String(theme)),
    apply: (theme) => {
      applied = theme;
    },
    write,
  });
  return { state, values, applied: () => applied };
}

test("unconfirmed account writes do not clear pending themes", async () => {
  const choice: ThemeChoice = { user: "a", theme: "ember" };
  const f = fixture((c) =>
    saveVerifiedTheme(c, {
      readUser: async () => "a",
      current: () => true,
      update: async () => null,
    }),
  );
  assert.equal(await f.state.choose(choice.user, choice.theme), false);
  assert.deepEqual(JSON.parse(f.values.get(THEME_CHOICE_KEY)!), [choice]);
});

test("pending themes of two accounts never overwrite each other", async () => {
  let online = false;
  const f = fixture(async () => online);
  await f.state.choose("a", "ember");
  await f.state.choose("b", "forest");
  assert.deepEqual(JSON.parse(f.values.get(THEME_CHOICE_KEY)!), [
    { user: "a", theme: "ember" },
    { user: "b", theme: "forest" },
  ]);
  f.state.applyAccount("a", "aqua");
  assert.equal(f.applied(), "ember");
  await Promise.resolve();
  await Promise.resolve();
  online = true;
  await f.state.choose("b", "forest");
  assert.deepEqual(JSON.parse(f.values.get(THEME_CHOICE_KEY)!), [{ user: "a", theme: "ember" }]);
});

test("legacy pending choice is restored and cleared on confirmed write", async () => {
  const f = fixture(async () => true);
  f.values.set(THEME_CHOICE_KEY, JSON.stringify({ user: "a", theme: "forest" }));
  f.state.applyAccount("a", "aqua");
  assert.equal(f.applied(), "forest");
  assert.equal(await f.state.choose("a", "forest"), true);
  assert.equal(f.values.has(THEME_CHOICE_KEY), false);
});

test("a retry in flight cannot overwrite a later choice or duplicate the request", async () => {
  const requests: ThemeChoice[] = [];
  let release: (saved: boolean) => void = () => {};
  const f = fixture((c) => {
    requests.push(c);
    return requests.length === 1
      ? new Promise<boolean>((resolve) => {
          release = resolve;
        })
      : Promise.resolve(true);
  });
  const first = f.state.choose("a", "ember");
  await Promise.resolve();
  f.state.applyAccount("a", "aqua");
  const latest = f.state.choose("a", "forest");
  assert.deepEqual(
    requests.map((c) => c.theme),
    ["ember"],
  );
  assert.equal(f.applied(), "forest");
  release(true);
  assert.equal(await first, true);
  assert.equal(await latest, true);
  assert.deepEqual(
    requests.map((c) => c.theme),
    ["ember", "forest"],
  );
  assert.equal(f.values.has(THEME_CHOICE_KEY), false);
});

test("an account switch or incorrect returned theme is not a successful save", async () => {
  const choice: ThemeChoice = { user: "a", theme: "ember" };
  let owner = "a";
  let calls = 0;
  assert.equal(
    await saveVerifiedTheme(choice, {
      readUser: async () => owner,
      current: () => owner === "a",
      update: async () => {
        calls++;
        owner = "b";
        return { id: "a", theme: "ember" };
      },
    }),
    false,
  );
  assert.equal(calls, 1);
  assert.equal(
    await saveVerifiedTheme(choice, {
      readUser: async () => owner,
      current: () => true,
      update: async () => {
        calls++;
        return { id: "a", theme: "ember" };
      },
    }),
    false,
  );
  assert.equal(calls, 1);
  assert.equal(
    await saveVerifiedTheme(choice, {
      readUser: async () => "a",
      current: () => true,
      update: async () => ({ id: "a", theme: "aqua" }),
    }),
    false,
  );
});
