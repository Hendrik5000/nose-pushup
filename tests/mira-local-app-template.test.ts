import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildLocalMiraAppTemplate,
  MIRA_LOCAL_APP_TEMPLATE_EXAMPLE,
} from "../src/lib/mira-local-app-template";
import { validateMarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring";
import { computePersonalActionGrants } from "../src/lib/mira-personal-apps";

test("the explicit local checklist has precisely requested content, no host grants", () => {
  const app = buildLocalMiraAppTemplate(MIRA_LOCAL_APP_TEMPLATE_EXAMPLE);
  assert.ok(app);
  assert.equal(app.schemaVersion, 3);
  assert.equal(app.name, "Reise");
  assert.deepEqual(app.blocks, [
    { type: "checklist", title: "Reise", items: ["Ausweis", "Wasser", "Ladekabel"] },
  ]);
  assert.deepEqual(computePersonalActionGrants(app), []);
});

test("the explicit local log preserves user-specified typed fields", () => {
  const app = buildLocalMiraAppTemplate(
    "Erstelle eine Protokoll-App namens Lernzeit mit Feldern: Text Fach; Zahl Minuten; Datum Tag",
  );
  assert.ok(app);
  assert.equal(app.schemaVersion, 4);
  assert.deepEqual(app.blocks, [
    {
      type: "entry-log",
      title: "Lernzeit",
      submitLabel: "Eintrag speichern",
      fields: [
        { type: "text", label: "Fach" },
        { type: "number", label: "Minuten" },
        { type: "date", label: "Tag" },
      ],
    },
  ]);
  assert.deepEqual(computePersonalActionGrants(app), []);
});

test("no speculative template or arbitrary code is accepted", () => {
  for (const prompt of [
    "Kannst du eine App bauen?",
    "Erstelle keine Checklisten-App namens Reise mit Punkten: A",
    "Erstelle eine Checklisten-App namens Reise mit Punkten: ",
    "Erstelle eine Checklisten-App namens Reise mit Punkten: 1;2;3;4;5;6;7;8;9",
    "Erstelle eine Checklisten-App namens Reise mit Punkten: <script>alert(1)</script>",
    "Erstelle eine Protokoll-App namens Reise mit Feldern: Passwort Token",
    "Erstelle eine Protokoll-App namens Reise mit Feldern: Text Name; Text Name",
  ]) {
    assert.equal(buildLocalMiraAppTemplate(prompt), null, prompt);
  }
});

test("personal timer is bounded and does not grant actions or enter shared manifests", () => {
  const app = buildLocalMiraAppTemplate("Erstelle eine Timer-App namens Fokus mit 25 Minuten");
  assert.ok(app);
  assert.deepEqual(app.blocks, [{ type: "timer", title: "Fokus", seconds: 1500 }]);
  assert.deepEqual(computePersonalActionGrants(app), []);
  assert.equal(
    buildLocalMiraAppTemplate("Erstelle eine Timer-App namens Fokus mit 121 Minuten"),
    null,
  );
  assert.equal(
    buildLocalMiraAppTemplate("Erstelle eine Timer-App namens Fokus mit 1 Sekunde"),
    null,
  );
  assert.throws(() => validateMarketplaceAuthoredManifest({ ...app, schemaVersion: 1 }));
  assert.throws(() =>
    validateMarketplaceAuthoredManifest({
      ...app,
      blocks: [{ ...app.blocks[0], code: "alert(1)" }],
    }),
  );
});
