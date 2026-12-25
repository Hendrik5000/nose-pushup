import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { filterGarageVehicles, sameGarageName } from "../src/lib/gta6-garage-filter";
import {
  createGta6Progress,
  GTA6_TUNING_AREAS,
  recordGta6VehiclePurchase,
} from "../src/lib/gta6-progress";

function garage() {
  const progress = createGta6Progress();
  recordGta6VehiclePurchase(progress, { name: "Coupé", className: "Sportwagen", price: 10 });
  recordGta6VehiclePurchase(progress, { name: "Coupé GT", className: "Sportwagen", price: 20 });
  recordGta6VehiclePurchase(progress, { name: "Transporter", className: "Sonstiges", price: 30 });
  progress.garage[1].tuningDone = [...GTA6_TUNING_AREAS];
  progress.garage[2].tuningDone = ["Motor", "Motor", "Motor", "Motor", "Motor", "Motor"];
  return progress;
}

test("class, normalized text and genuine tuning completion combine without changing entries", () => {
  const { garage: cars } = garage();
  const before = structuredClone(cars);
  assert.deepEqual(filterGarageVehicles(cars, "  COUPE ", "Sportwagen", "complete"), [cars[1]]);
  assert.deepEqual(filterGarageVehicles(cars, "coupe", "Sportwagen", "open"), [cars[2]]);
  assert.deepEqual(filterGarageVehicles(cars, "coupe", "Sonstiges", "all"), []);
  assert.deepEqual(filterGarageVehicles(cars, "gt sportwagen", "", "all"), [cars[1]]);
  assert.deepEqual(filterGarageVehicles(cars, "", "", "all"), cars);
  assert.deepEqual(cars, before);
});

test("matching vehicle names are hints only and confirmed purchase preserves distinct identity", () => {
  const progress = garage();
  const matches = sameGarageName(progress.garage, "  COUPE  ");
  assert.equal(matches.length, 1);
  assert.equal(matches[0].name, "Coupé");
  assert.deepEqual(sameGarageName(progress.garage, "Coup"), []);
  assert.deepEqual(sameGarageName(progress.garage, "  "), []);
  const oldId = matches[0].id;
  recordGta6VehiclePurchase(progress, { name: "Coupé", className: "Sportwagen", price: 99 });
  assert.equal(sameGarageName(progress.garage, "Coupé").length, 2);
  assert.notEqual(progress.garage[0].id, oldId);
  assert.equal(progress.garage.find((car) => car.id === oldId)?.purchasePrice, 10);
});

test("read-only filtering keeps photo shelves mounted and preserves original poster input", () => {
  const panel = readFileSync("src/components/gta/Gta6Garage.tsx", "utf8");
  const hub = readFileSync("src/components/gta/Gta6Hub.tsx", "utf8");
  assert.match(hub, /<Gta6Garage key=\{userId\}/);
  assert.match(panel, /progress\.garage\.map\(\(vehicle\)/);
  assert.match(panel, /hidden=\{!matchingIds\.has\(vehicle.id\)\}/);
  assert.match(panel, /<Gta6GaragePoster userId=\{userId\} vehicles=\{progress.garage\}/);
  assert.match(panel, /duplicates.length > 0 &&\s*!window.confirm/);
  assert.match(panel, /showHistory \? vehicle.history : vehicle.history.slice\(0, 6\)/);
  assert.match(panel, /aria-expanded=\{showHistory\}/);
});
