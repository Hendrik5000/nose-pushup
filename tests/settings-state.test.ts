import assert from "node:assert/strict";
import test from "node:test";
import { PROFILE_SETTINGS_GROUPS } from "../src/lib/profile-settings.ts";
import { SETTINGS_TURNS, settingsState, type SettingsFacts } from "../src/lib/settings-state.ts";

const facts: SettingsFacts = {
  profile: { name: "Alex", sound: true, haptics: false, share: true, streak: 12 },
  guest: false,
  permission: "default",
  device: {
    theme: "Eisblau",
    accent: "Neutral",
    style: "Apple HIG",
    navigation: "Unten",
    text: "Standard",
    motion: "Automatisch",
  },
};

test("every category has a colour, and neighbours in a group can be told apart", () => {
  for (const { categories } of PROFILE_SETTINGS_GROUPS)
    for (const [index, id] of categories.entries()) {
      assert.equal(typeof SETTINGS_TURNS[id], "number", id);
      const next = categories[index + 1];
      if (!next) continue;
      const apart = Math.abs(((SETTINGS_TURNS[id] - SETTINGS_TURNS[next] + 540) % 360) - 180);
      assert.ok(apart >= 40, `${id} and ${next}: ${apart}`);
    }
});

test("a row says what is set right now", () => {
  assert.equal(settingsState("controls", facts), "Ton an, Vibration aus");
  assert.equal(settingsState("privacy", facts), "Freunde sehen deine Tageswerte");
  assert.equal(settingsState("profile", facts), "Alex");
  assert.equal(settingsState("history", facts), "12 Tage in Folge trainiert");
  assert.equal(
    settingsState("history", { ...facts, profile: { ...facts.profile!, streak: 1 } }),
    "1 Tag in Folge trainiert",
  );
  assert.equal(settingsState("notifications", facts), "Auf diesem Gerät noch nicht erlaubt");
  assert.equal(settingsState("appearance", facts), "Eisblau, Stil Apple HIG");
  assert.equal(settingsState("alo-lokal", facts), "Schrift Standard, Bewegung Automatisch");
});

test("nothing is claimed while it is unknown", () => {
  const unknown: SettingsFacts = {
    profile: null,
    guest: false,
    permission: "checking",
    device: null,
  };
  for (const id of Object.keys(SETTINGS_TURNS) as (keyof typeof SETTINGS_TURNS)[])
    assert.equal(settingsState(id, unknown), null, id);
  assert.equal(
    settingsState("profile", { ...unknown, guest: true }),
    "Gastzugang, noch kein Konto",
  );
  assert.equal(
    settingsState("history", { ...facts, profile: { ...facts.profile!, streak: 0 } }),
    null,
  );
});
