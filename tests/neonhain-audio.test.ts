import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { neonhainSoundMix, readNeonhainAudio } from "../src/lib/neonhain-audio.ts";

test("Neonhain audio only accepts bounded cues from the current opaque frame", () => {
  const frame = {} as Window;
  const data = { type: "alo:neonhain:audio:v1", zone: "beach", motor: "electric", drive: 0.6 };
  const msg = { source: frame, origin: "null", data };
  assert.deepEqual(readNeonhainAudio(msg, frame), { zone: "beach", motor: "electric", drive: 0.6 });
  assert.equal(readNeonhainAudio({ ...msg, source: {} as Window }, frame), null);
  assert.equal(readNeonhainAudio({ ...msg, origin: "https://example.test" }, frame), null);
  assert.equal(readNeonhainAudio(msg, null), null);
  for (const payload of [
    { type: "alo:neonhain:pause" },
    { zone: "__proto__" },
    { motor: "other" },
    { drive: NaN },
    { drive: Infinity },
    { drive: 1.01 },
    { drive: -0.01 },
    { drive: "0.5" },
    { fx: "siren" },
    { fx: 3 },
  ])
    assert.equal(readNeonhainAudio({ ...msg, data: { ...data, ...payload } }, frame), null);
});

test("Neonhain audio has four distinct places and separate motor curves", () => {
  const source = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
  const zone = vm.runInNewContext(
    source.match(/function neonhainSoundZone\(x, z, altitude\) \{[\s\S]*?\n {6}\}/)?.[0] +
      ";neonhainSoundZone;",
    {
      CITY_PLACES: [{ id: "harbor-workshop", x: 101, z: 15 }],
      RESTAURANT_X: 16,
      RESTAURANT_FRONT: 62,
      WORLD_HALF: 186,
      EAST_REGION: { coast: 510, halfDepth: 174 },
    },
  );
  assert.equal(zone(0, 164, 0), "beach");
  assert.equal(zone(16, 62, 0), "market");
  assert.equal(zone(1050, 111, 0), "airport");
  assert.equal(zone(102, 14, 0), "workshop");
  const profiles = (["beach", "market", "airport", "workshop"] as const).map((z) =>
    neonhainSoundMix({ zone: z, motor: "off", drive: 0 }),
  );
  assert.equal(new Set(profiles.map((profile) => profile.cutoff)).size, 4);
  const a = neonhainSoundMix({ zone: "city", motor: "electric", drive: 0.8 });
  const b = neonhainSoundMix({ zone: "city", motor: "combustion", drive: 0.8 });
  assert.ok(a.electric > 0 && b.combustion > 0);
  assert.equal(a.combustion + b.electric, 0);
  assert.notEqual(a.motorHz, b.motorHz);
  const quiet = neonhainSoundMix({ zone: "silent", motor: "off", drive: 0 });
  assert.equal(quiet.ambient + quiet.electric + quiet.combustion, 0);
});

test("Neonhain audio carries jets, wind and one-shot effects without mixing in an engine", () => {
  const frame = {} as Window;
  const data = {
    type: "alo:neonhain:audio:v1",
    zone: "city",
    motor: "jet",
    drive: 0.5,
    fx: "boom",
  };
  assert.deepEqual(readNeonhainAudio({ source: frame, origin: "null", data }, frame), {
    zone: "city",
    motor: "jet",
    drive: 0.5,
    fx: "boom",
  });
  const jet = neonhainSoundMix({ zone: "city", motor: "jet", drive: 1 });
  const wind = neonhainSoundMix({ zone: "city", motor: "wind", drive: 1 });
  const car = neonhainSoundMix({ zone: "city", motor: "combustion", drive: 1 });
  assert.ok(jet.jet > 0 && wind.wind > jet.wind && wind.jet === 0);
  assert.equal(jet.electric + jet.combustion + wind.electric + wind.combustion, 0);
  assert.equal(car.jet + car.wind, 0);
});
