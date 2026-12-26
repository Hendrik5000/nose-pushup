import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const page = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");
const profile = page.slice(page.indexOf('case "profile":'), page.indexOf('case "apps":'));

test("profile controls distinguish changed drafts and disable unchanged saves", () => {
  assert.match(profile, /props\.displayName\.trim\(\) !== \(profile\.display_name/);
  assert.match(profile, /props\.avatarUrl\.trim\(\) !== \(profile\.avatar_url/);
  assert.match(profile, /disabled=\{props\.saving \|\| !profile \|\| !changed\}/);
  assert.match(profile, /Ungespeicherte Änderungen/);
  assert.match(profile, /bg-foreground[^"]*text-background/);
});

test("discard restores confirmed profile values without a server write", () => {
  assert.match(profile, /props\.setDisplayName\(profile\.display_name \?\? ""\)/);
  assert.match(profile, /props\.setAvatarUrl\(profile\.avatar_url \?\? ""\)/);
  assert.match(profile, /Verwerfen/);
  assert.doesNotMatch(profile, /supabase|\.update\(/);
});

test("fields cannot be changed while saving", () => {
  assert.ok(profile.match(/disabled=\{props\.saving \|\| !profile\}/g)!.length >= 3);
  assert.match(page, /disabled=\{disabled\}/);
});

test("saving requires confirmed account, current scope and matching returned profile", async () => {
  const { runInNewContext } = await import("node:vm");
  const { stripTypeScriptTypes } = await import("node:module");
  const body = stripTypeScriptTypes(
    page.slice(page.indexOf("  const save = async"), page.indexOf("  const saveSetting =")),
  );
  for (const outcome of [
    "success",
    "wrong-before",
    "wrong-after",
    "wrong-return",
    "network",
    "scope-change",
    "unchanged",
  ]) {
    const owner = "owner-a",
      scope = { current: 1 };
    const profile = { id: owner, display_name: "Old", avatar_url: null };
    const applied: unknown[] = [];
    const statuses: (string | null)[] = [];
    const writes: unknown[] = [];
    let reads = 0;
    const query = {
      update(patch: unknown) {
        writes.push(patch);
        return query;
      },
      eq(key: string, id: string) {
        assert.equal(key, "id");
        assert.equal(id, owner);
        return query;
      },
      select() {
        return query;
      },
      async single() {
        if (outcome === "network") throw Error("network");
        if (outcome === "scope-change") scope.current++;
        return {
          data: {
            id: outcome === "wrong-return" ? "other" : owner,
            display_name: "New",
            avatar_url: null,
          },
          error: null,
        };
      },
    };
    const handler = runInNewContext(body + "\nsave;", {
      profile,
      profileLoading: false,
      profileError: false,
      displayName: outcome === "unchanged" ? "Old" : "New",
      avatarUrl: "",
      workoutScope: scope,
      profileSaveScope: { current: null },
      setSaving: () => {},
      setMsg: (s: string | null) => statuses.push(s),
      applyProfile: (p: unknown) => applied.push(p),
      PROFILE_SETTINGS_COLS: "fixture",
      supabase: {
        from: (table: string) => {
          assert.equal(table, "profiles");
          return query;
        },
        auth: {
          getUser: async () => ({
            data: {
              user: {
                id:
                  (++reads === 1 && outcome === "wrong-before") ||
                  (reads === 2 && outcome === "wrong-after")
                    ? "other"
                    : owner,
              },
            },
            error: null,
          }),
        },
      },
    });
    await handler();
    assert.equal(applied.length, outcome === "success" ? 1 : 0, outcome);
    assert.equal(writes.length, ["unchanged", "wrong-before"].includes(outcome) ? 0 : 1, outcome);
    assert.equal(statuses.includes("Profil aktualisiert"), outcome === "success", outcome);
  }
});
