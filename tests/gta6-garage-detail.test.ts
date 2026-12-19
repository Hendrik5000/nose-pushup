import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the garage keeps actions discoverable without opening multiple forms by default", () => {
  const panel = readFileSync("src/components/gta/Gta6Garage.tsx", "utf8");
  const shelf = readFileSync("src/components/gta/Gta6GaragePhotoShelf.tsx", "utf8");
  const hub = readFileSync("src/components/gta/Gta6Hub.tsx", "utf8");
  assert.match(panel, /<details className="alo-disclosure">[\s\S]*Garagenposter/);
  assert.match(
    panel,
    /<details className="alo-disclosure" open=\{progress.garage.length === 0 \|\| undefined\}/,
  );
  assert.match(panel, /aria-pressed=\{done\}/);
  assert.match(panel, /<details ref=\{editor\}>[\s\S]*Eintrag hinzufügen/);
  assert.match(shelf, /<summary className=[^>]+>[\s\S]*Foto hinzufügen/);
  assert.match(hub, /alo-gta-garage-width max-w-6xl px-2.5/);
});
