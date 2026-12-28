import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getCatalogVersionChanges,
  observeCatalogVersion,
  readCatalogVersionHistory,
} from "../src/lib/marketplace-version-history.ts";
const app = {
  id: "alo-example",
  version: "1.0.0",
  name: "Beispiel",
  description: "Alt",
  permissions: ["alo.navigate"],
};
const store = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
};
test("observed versions are account-bound and identical observations do not create fake releases", () => {
  const storage = store();
  const first = observeCatalogVersion(storage, "a", app, 1000);
  assert.equal(first.saved, true);
  assert.deepEqual(observeCatalogVersion(storage, "a", app, 2000).entries, first.entries);
  assert.deepEqual(readCatalogVersionHistory(storage, "b", app.id), []);
  assert.equal(observeCatalogVersion(storage, null, app, 3000).saved, false);
});
test("explicit catalog changes are shown before any further action", () => {
  const storage = store();
  observeCatalogVersion(storage, "a", app, 1000);
  const updated = observeCatalogVersion(
    storage,
    "a",
    { ...app, version: "1.1.0", description: "Neu", permissions: ["alo.open-existing-tool"] },
    2000,
  );
  assert.deepEqual(getCatalogVersionChanges(updated.entries[1], updated.entries[0]), [
    "Katalogversion: 1.0.0 → 1.1.0",
    "Beschreibung wurde geändert.",
    "Neu angegebene Berechtigungen: alo.open-existing-tool",
    "Nicht mehr angegebene Berechtigungen: alo.navigate",
  ]);
  const sameVersion = observeCatalogVersion(
    storage,
    "a",
    { ...app, version: "1.1.0", description: "Korrigiert" },
    3000,
  );
  assert.equal(sameVersion.entries.length, 3);
  assert.ok(getCatalogVersionChanges(sameVersion.entries[1], sameVersion.entries[0]).length > 0);
});
test("bounded history, malformed and inaccessible storage", () => {
  const storage = store();
  for (let i = 0; i < 8; i++)
    observeCatalogVersion(storage, "a", { ...app, version: "1.0." + i }, i);
  assert.equal(readCatalogVersionHistory(storage, "a", app.id).length, 5);
  const bad = {
    getItem: () => "{",
    setItem: () => {
      throw Error("blocked");
    },
  };
  assert.deepEqual(readCatalogVersionHistory(bad, "a", app.id), []);
  assert.equal(observeCatalogVersion(bad, "a", app, 1000).saved, false);
  assert.equal(observeCatalogVersion(storage, "a", { ...app, id: "../bad" }, 1000).saved, false);
});
test("catalog distinguishes local observations from installed and official release versions", () => {
  const source = readFileSync(
    new URL("../src/components/marketplace/MarketplaceAppCatalog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /Katalog-Versionshistorie/);
  assert.match(source, /hier gesehen am/);
  assert.match(
    source.replace(/\s+/g, " "),
    /keine offiziellen Veröffentlichungstermine oder installierten Programmversionen/,
  );
  assert.match(source, /catalogHistory\?\.id === selected.id/);
});
