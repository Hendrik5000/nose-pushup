import assert from "node:assert/strict";
import { test } from "node:test";
import { mapPlace, places, searchPlaces } from "../src/lib/gta6-places";

const names = (q: string) => searchPlaces(q).matches.map((p) => p.name);

test("official location slugs and names resolve independently", () => {
  assert.deepEqual(
    places.map((p) => p.slug),
    ["vice-city", "leonida-keys", "grassrivers", "port-gellhorn", "ambrosia", "kalaga"],
  );
  for (const p of places) {
    assert.deepEqual(names(p.name), [p.name]);
    assert.deepEqual(names(p.slug), [p.name]);
  }
});
test("German questions, aliases, prefixes and categories", () => {
  assert.deepEqual(names("Wo ist Ocean Beach?"), ["Vice City"]);
  assert.deepEqual(names("VC Port"), ["Vice City"]);
  assert.deepEqual(names("SÜMPFE"), ["Grassrivers"]);
  assert.deepEqual(names("ambro"), ["Ambrosia"]);
  assert.deepEqual(names("Natur"), ["Grassrivers", "Mount Kalaga"]);
  assert.deepEqual(names("Vergleiche VC mit den Keys"), ["Vice City", "Leonida Keys"]);
});
test("typos are labeled and unknown places stay empty", () => {
  for (const term of ["Ambroisa", "Ambrosa", "Ambrossia", "Ambrosja"]) {
    assert.equal(searchPlaces(term).fuzzy, true);
    assert.deepEqual(names(term), ["Ambrosia"]);
  }
  assert.deepEqual(names("Los Santos"), []);
  assert.deepEqual(names("Vice Ctiy"), ["Vice City"]);
  assert.equal(searchPlaces("Vice Ctiy").fuzzy, true);
  assert.deepEqual(names("Port Gelhorn"), ["Port Gellhorn"]);
  assert.deepEqual(names("xy"), []);
  assert.equal(names("").length, 6);
});
test("map hash handles encoded names, extra parameters and other sections", () => {
  assert.equal(mapPlace("#map?place=Vice%20City"), "Vice City");
  assert.equal(mapPlace("#map?a=b&place=Mount+Kalaga"), "Mount Kalaga");
  assert.equal(mapPlace("#home?place=Ambrosia"), "");
  assert.equal(mapPlace("#map"), "");
});
