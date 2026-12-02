import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  EMPTY_MARKETPLACE_PUBLISHED_INSTALL_STATE,
  installMarketplacePublishedApp,
  renameMarketplacePublishedApp,
} from "../src/lib/marketplace-authoring";

const APP_ID = "8c2e1891-c4da-4c12-a47d-9fb0bda5d712";
const OTHER_APP_ID = "0f57e7b3-6f2b-4b8e-9d8e-2b19b7e6d211";

function twoAppsInstalled() {
  const first = installMarketplacePublishedApp(
    EMPTY_MARKETPLACE_PUBLISHED_INSTALL_STATE,
    APP_ID,
    1,
    { name: "Trainingsstart", icon: "training" },
  );
  return installMarketplacePublishedApp(first, OTHER_APP_ID, 2, {
    name: "Wissensquiz",
    icon: "game",
  });
}

test("rename sets a local display name and leaves other installs untouched", () => {
  const state = twoAppsInstalled();
  const renamed = renameMarketplacePublishedApp(state, APP_ID, "  Kraftstart  ");
  assert.equal(renamed.installs[0]?.appId, APP_ID);
  assert.equal(renamed.installs[0]?.manifestName, "Kraftstart");
  assert.equal(renamed.installs[0]?.version, 1);
  assert.equal(renamed.installs[0]?.enabled, false);
  assert.equal(renamed.installs[1]?.manifestName, "Wissensquiz");
});

test("rename keeps schema shape and overwrites a previous display name", () => {
  const state = twoAppsInstalled();
  const once = renameMarketplacePublishedApp(state, APP_ID, "Kraftstart");
  const twice = renameMarketplacePublishedApp(once, APP_ID, "Neuer Kraftstart");
  assert.deepEqual(twice.installs[0], {
    appId: APP_ID,
    version: 1,
    enabled: false,
    manifestName: "Neuer Kraftstart",
    icon: "training",
  });
});

test("rename throws for apps that are not installed on this device", () => {
  const state = twoAppsInstalled();
  assert.throws(
    () => renameMarketplacePublishedApp(state, "f3cf2e93-2a53-4d29-9ef8-1c0e64f7d311", "X"),
    /nicht installiert/,
  );
  assert.throws(
    () => renameMarketplacePublishedApp(EMPTY_MARKETPLACE_PUBLISHED_INSTALL_STATE, APP_ID, "X"),
    /nicht installiert/,
  );
});

test("rename validates names like the rest of marketplace authoring (safeText)", () => {
  const state = twoAppsInstalled();
  assert.throws(() => renameMarketplacePublishedApp(state, APP_ID, ""), /App-Name/);
  assert.throws(() => renameMarketplacePublishedApp(state, APP_ID, "   "), /App-Name/);
  assert.throws(() => renameMarketplacePublishedApp(state, APP_ID, null), /App-Name/);
  assert.throws(() => renameMarketplacePublishedApp(state, APP_ID, "A".repeat(49)), /App-Name/);
  assert.equal(
    renameMarketplacePublishedApp(state, APP_ID, "A".repeat(48)).installs[0]?.manifestName,
    "A".repeat(48),
  );
});

test("the marketplace custom-apps UI wires the rename flow end to end", () => {
  const component = readFileSync("src/components/marketplace/MarketplaceCustomApps.tsx", "utf8");
  assert.match(component, /renameMarketplacePublishedApp/);
  assert.match(component, /aria-expanded=\{renamingAppId === selectedApp\.appId\}/);
  assert.match(component, /aria-label=\{`Neuer Name f\u00fcr \$\{selectedApp\.manifest\.name\}`\}/);
  assert.match(component, /Name speichern/);
  assert.match(component, /maxLength=\{48\}/);
  assert.match(component, /Umbenennen/);
});
