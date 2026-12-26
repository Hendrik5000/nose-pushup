import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchMarketplaceApps } from "../src/lib/marketplace-search.ts";

const apps = [
  { id: "sports", name: "Alo Sports", publisher: "Alo", description: "Fußball und Spieltage" },
  { id: "football", name: "Fußball", publisher: "Alo", description: "Bundesliga Tabelle" },
  { id: "other", name: "Nexus Chat", publisher: "Nexus", description: "Nachrichten" },
  { id: "mira", name: "Mira", publisher: "Alo", description: "Assistentin" },
  { id: "calendar", name: "Kalender", publisher: "Alo", description: "Termine für Schüler" },
];

test("search handles German spelling and accents and ranks exact names before descriptions", () => {
  assert.deepEqual(
    searchMarketplaceApps(apps, "FUSSBALL")?.map((app) => app.id),
    ["football", "sports"],
  );
  assert.deepEqual(
    searchMarketplaceApps(apps, "SCHULER")?.map((app) => app.id),
    ["calendar"],
  );
  assert.deepEqual(
    searchMarketplaceApps(apps, "nexus-chat")?.map((app) => app.id),
    ["other"],
  );
});

test("multiple terms match across name, publisher and description, regardless of word order", () => {
  assert.deepEqual(
    searchMarketplaceApps(apps, "Tabelle Alo fussball")?.map((app) => app.id),
    ["football"],
  );
  assert.deepEqual(
    searchMarketplaceApps(apps, "Alo Assistentin")?.map((app) => app.id),
    ["mira"],
  );
  assert.deepEqual(searchMarketplaceApps(apps, "Mira Bundesliga"), []);
});

test("empty, punctuation and access-filtered inputs never add unprovided apps", () => {
  assert.equal(searchMarketplaceApps(apps, "  "), null);
  assert.deepEqual(searchMarketplaceApps(apps, "!!!"), []);
  assert.deepEqual(
    searchMarketplaceApps(
      apps.filter((app) => app.id !== "football"),
      "fussball",
    )?.map((app) => app.id),
    ["sports"],
  );
  assert.deepEqual(searchMarketplaceApps([], "Alo"), []);
  assert.equal(apps[0].id, "sports");
});

test("Marketplace searches only the current filtered catalog and labels its scope", () => {
  const panel = readFileSync("src/components/marketplace/MarketplaceAppCatalog.tsx", "utf8");
  assert.match(panel, /searchMarketplaceApps\(availablePlugins, query\)/);
  assert.match(
    panel,
    /availablePlugins = manageInstalled\s*\? marketplaceInstalledApps\(plugins, installedIds\)\s*:\s*discoveryPlugins/,
  );
  assert.match(panel, /maxLength=\{160\}/);
  assert.match(panel, /Noch nicht installierte Apps/);
});
