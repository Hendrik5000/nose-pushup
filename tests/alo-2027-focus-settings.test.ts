import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  startFocus,
  stopFocus,
  normalizeFocusState,
  isValidFocusState,
  focusOptions,
  focusRemainingMs,
  shouldFilterFocusDistractions,
  configureFocus,
} from "../src/lib/focus-mode.ts";
const now = 1_700_000_000_000;
const options = {
  duration: 60,
  allowedApps: ["mira", "training"],
  filterDistractions: true,
} as const;
test("legacy timer remains 25 minutes and existing records normalize without changes", () => {
  assert.deepEqual(startFocus(now), { endsAt: now + 25 * 60000 });
  assert.deepEqual(normalizeFocusState(startFocus(now), now), startFocus(now));
  assert.equal(isValidFocusState({ endsAt: now + 90 * 60000 }, now), false);
});
test("chosen duration and focus filter survive timer restoration, stop and expiration", () => {
  const config = { ...options, allowedApps: [...options.allowedApps] };
  const state = startFocus(now, config);
  assert.equal(state.endsAt, now + 60 * 60000);
  assert.deepEqual(normalizeFocusState(state, now), state);
  assert.equal(focusRemainingMs(state, now + 30 * 60000), 30 * 60000);
  assert.equal(shouldFilterFocusDistractions(state, now), true);
  assert.equal(shouldFilterFocusDistractions(state, now + 60 * 60000), false);
  const stopped = stopFocus(state);
  assert.deepEqual(focusOptions(stopped), config);
  assert.equal(shouldFilterFocusDistractions(stopped, now), false);
  assert.deepEqual(configureFocus(config), stopped);
});
test("invalid options, unknown destinations, and far-future deadline fail closed", () => {
  assert.equal(
    isValidFocusState(
      {
        endsAt: now + 60 * 60000,
        options: { duration: 60, allowedApps: ["admin"], filterDistractions: true },
      },
      now,
    ),
    false,
  );
  assert.equal(
    isValidFocusState(
      { endsAt: now + 61 * 60000, options: { ...options, allowedApps: [...options.allowedApps] } },
      now,
    ),
    false,
  );
  assert.equal(
    isValidFocusState(
      { endsAt: null, options: { duration: 999, allowedApps: [], filterDistractions: true } },
      now,
    ),
    false,
  );
});
test("UI filter is confined to actual Today chat preview and skips its load while active", () => {
  const card = readFileSync(
    new URL("../src/components/alo/FocusModeCard.tsx", import.meta.url),
    "utf8",
  );
  const workspace = readFileSync(
    new URL("../src/components/alo/AloWorkspace.tsx", import.meta.url),
    "utf8",
  );
  assert.match(card.replace(/\s+/g, " "), /Kein App-Blocker|kein systemweiter App-Blocker/);
  assert.match(card, /aria-label="Erlaubte Schnellzugriffe im Fokus"/);
  assert.match(workspace, /<FocusModeCard onFilterChange=\{setFocusFiltered\}/);
  assert.match(workspace, /if \(focusFiltered\) \{\s*setImportant\(\[\]\)/);
  assert.match(workspace, /!focusFiltered && \(/);
});
