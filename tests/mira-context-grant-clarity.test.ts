import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const controls = readFileSync(
  new URL("../src/components/alo/MiraContextControls.tsx", import.meta.url),
  "utf8",
);

test("Mira context controls describe reading and distinguish it from modifying data", () => {
  assert.match(controls, /Was darf Mira mit Training\?/);
  assert.match(controls, /Was darf Mira mit Nexus\?/);
  assert.match(controls, /Lesen für KI-Kontext: Profil/);
  assert.match(controls, /Lesen für KI-Kontext: Namen und Beschreibungen/);
  assert.match(controls, /Ändern: Diese Datenfreigabe erteilt kein Recht/);
  assert.match(controls, /Ändern: Diese Freigabe erlaubt kein Senden, Bearbeiten oder Löschen/);
  assert.match(controls, /Direktnachrichten sind nicht enthalten/);
  assert.match(
    controls,
    /Notiztitel zur\s+Auswahl anzeigen; eine Aufgabe daraus entsteht erst nach Bestätigung/,
  );
});

test("Mira context controls retain the confirmation and reject changed grants or account scope", () => {
  assert.match(
    controls,
    /useSyncExternalStore\(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch\)/,
  );
  assert.match(controls, /key=\{JSON\.stringify\(\[userId, epoch\]\)\}/);
  const review = controls.indexOf("!window.confirm(");
  const write = controls.indexOf("saveMiraGrants(next, userId)");
  const change = controls.indexOf("JSON.stringify(getMiraGrants(userId)) !== before", review);
  assert.ok(review >= 0 && change > review && write > change);
  assert.match(controls.slice(review, write), /getAloOwnerEpoch\(\) !== epoch/);
  assert.match(controls, /Raumzugriff nicht bestätigt/);
});
