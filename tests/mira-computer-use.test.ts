import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  navigateMiraRoute,
  planMiraPointerSteps,
  setActiveMiraRouter,
} from "../src/lib/mira-computer-use.ts";

test("pointer plan: apps are opened via the route map", () => {
  const steps = planMiraPointerSteps("Öffne die Einstellungen");
  assert.equal(steps.length, 1);
  assert.deepEqual(steps[0], { kind: "open", label: "Einstellungen", route: "/profile" });

  const sport = planMiraPointerSteps("geh zur Fußball-App");
  assert.equal(sport.length, 1);
  assert.deepEqual(sport[0], { kind: "open", label: "Alo Fußball", route: "/football" });
});

test("pointer plan opens a uniquely named installed personal app before static routes", () => {
  const steps = planMiraPointerSteps("Öffne Trainingsstart", [
    { appId: "draft/42", name: "Trainingsstart" },
  ]);
  assert.deepEqual(steps[0], {
    kind: "open",
    label: "Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2F42",
  });
});

test("pointer plan opens installed personal apps from polite German and English commands", () => {
  const app = [{ appId: "draft/42", name: "Trainingsstart" }];
  for (const instruction of [
    "Öffne bitte Trainingsstart",
    "Open Trainingsstart",
    "Launch Trainingsstart",
    "Please open Trainingsstart",
    "Open the app Trainingsstart",
    "Please open my app Trainingsstart",
  ]) {
    assert.deepEqual(planMiraPointerSteps(instruction, app)[0], {
      kind: "open",
      label: "Trainingsstart",
      route: "/marketplace",
      hash: "openMiraApp=draft%2F42",
    });
  }

  assert.deepEqual(planMiraPointerSteps("Please open-minded Trainingsstart", app), []);
});

test("pointer plan opens installed personal apps from polite English and German questions", () => {
  const app = [{ appId: "draft/42", name: "Trainingsstart" }];
  const expected = {
    kind: "open",
    label: "Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2F42",
  };

  for (const instruction of [
    "Can you open Trainingsstart?",
    "Could you open my app Trainingsstart?",
    "Would you please launch Trainingsstart?",
    "Can you please open the app Trainingsstart?",
    "Kannst du Trainingsstart öffnen?",
    "Könntest du bitte meine App Trainingsstart öffnen?",
    "Würdest du bitte die App Trainingsstart öffnen?",
  ]) {
    assert.deepEqual(planMiraPointerSteps(instruction, app)[0], expected, instruction);
  }

  const exactFullTitle = planMiraPointerSteps(
    "Würdest du bitte die App Trainingsstart öffnen?",
    [
      { appId: "draft/full", name: "Die App Trainingsstart" },
      { appId: "draft/base", name: "Trainingsstart" },
    ],
  );
  assert.deepEqual(exactFullTitle[0], {
    kind: "open",
    label: "Die App Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2Ffull",
  });

  const ambiguous = planMiraPointerSteps("Can you open Trainingsstart?", [
    { appId: "draft/one", name: "Trainingsstart" },
    { appId: "draft/two", name: "Trainingsstart" },
  ]);
  assert.deepEqual(ambiguous[0], {
    kind: "unresolved",
    label: "Trainingsstart",
    reason: "ambiguous_personal_app",
  });

  assert.deepEqual(planMiraPointerSteps("Could you tell me how to open Trainingsstart?", app), []);
  assert.deepEqual(planMiraPointerSteps("Can you not open Trainingsstart?", app), []);
});

test("pointer plan recognizes an App descriptor for a personal app", () => {
  const steps = planMiraPointerSteps("Öffne die App Trainingsstart", [
    { appId: "draft/42", name: "Trainingsstart" },
  ]);
  assert.deepEqual(steps[0], {
    kind: "open",
    label: "Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2F42",
  });

  const exactFullName = planMiraPointerSteps("Öffne die App Trainingsstart", [
    { appId: "draft/full", name: "App Trainingsstart" },
    { appId: "draft/base", name: "Trainingsstart" },
  ]);
  assert.deepEqual(exactFullName[0], {
    kind: "open",
    label: "App Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2Ffull",
  });

  const ambiguous = planMiraPointerSteps("Öffne die App Trainingsstart", [
    { appId: "draft/one", name: "Trainingsstart" },
    { appId: "draft/two", name: "Trainingsstart" },
  ]);
  assert.deepEqual(ambiguous[0], {
    kind: "unresolved",
    label: "App Trainingsstart",
    reason: "ambiguous_personal_app",
  });
});

test("pointer plan checks exact English app titles before removing the article", () => {
  const exactTitle = planMiraPointerSteps("Open The Fitness Tracker", [
    { appId: "draft/the", name: "The Fitness Tracker" },
    { appId: "draft/base", name: "Fitness Tracker" },
  ]);
  assert.deepEqual(exactTitle[0], {
    kind: "open",
    label: "The Fitness Tracker",
    route: "/marketplace",
    hash: "openMiraApp=draft%2Fthe",
  });

  const article = planMiraPointerSteps("Open the Fitness Tracker", [
    { appId: "draft/base", name: "Fitness Tracker" },
  ]);
  assert.deepEqual(article[0], {
    kind: "open",
    label: "Fitness Tracker",
    route: "/marketplace",
    hash: "openMiraApp=draft%2Fbase",
  });
});

test("pointer plan opens a personal app after a possessive App descriptor", () => {
  const steps = planMiraPointerSteps("Öffne meine App Trainingsstart", [
    { appId: "draft/42", name: "Trainingsstart" },
  ]);
  assert.deepEqual(steps[0], {
    kind: "open",
    label: "Trainingsstart",
    route: "/marketplace",
    hash: "openMiraApp=draft%2F42",
  });
});

test("pointer plan does not launch a partial static route or choose an ambiguous personal app", () => {
  const unmatched = planMiraPointerSteps("Öffne Trainingsstart");
  assert.deepEqual(unmatched[0], {
    kind: "click",
    label: "Trainingsstart",
    target: "Trainingsstart",
  });

  const ambiguous = planMiraPointerSteps("Öffne Trainingsstart", [
    { appId: "draft/one", name: "Trainingsstart" },
    { appId: "draft/two", name: "Trainingsstart" },
  ]);
  assert.deepEqual(ambiguous[0], {
    kind: "unresolved",
    label: "Trainingsstart",
    reason: "ambiguous_personal_app",
  });

  assert.deepEqual(planMiraPointerSteps("Öffne Training")[0], {
    kind: "open",
    label: "Training",
    route: "/training",
  });
});

test("personal-app navigation preserves the encoded app ID in the route hash", () => {
  const navigations: Array<{ to: string; hash?: string }> = [];
  setActiveMiraRouter({ navigate: (options) => navigations.push(options) });
  try {
    navigateMiraRoute("/marketplace", "openMiraApp=draft%2F42");
    assert.deepEqual(navigations, [{ to: "/marketplace", hash: "openMiraApp=draft%2F42" }]);
  } finally {
    setActiveMiraRouter(null);
  }
});

test("pointer plan: multi-step instructions are split into ordered steps", () => {
  const steps = planMiraPointerSteps(
    "Öffne Einstellungen und klicke auf Design, dann scrolle nach unten",
  );
  assert.equal(steps.length, 3);
  assert.equal(steps[0].kind, "open");
  assert.equal(steps[1].kind, "click");
  assert.equal(steps[2].kind, "scroll");
  assert.match(steps[1].kind === "click" ? steps[1].target : "", /[Dd]esign/);
});

test("pointer plan: click, type and scroll are recognized", () => {
  const click = planMiraPointerSteps("Klicke auf Lieblingsteams");
  assert.deepEqual(click[0], { kind: "click", label: "Lieblingsteams", target: "Lieblingsteams" });

  const type = planMiraPointerSteps('Tippe "Krafttraining" in das Suchfeld');
  assert.equal(type[0].kind, "type");
  if (type[0].kind === "type") {
    assert.equal(type[0].text, "Krafttraining");
    assert.match(type[0].target, /[Ss]uchfeld/);
  }

  const scroll = planMiraPointerSteps("Scrolle nach unten");
  assert.deepEqual(scroll[0], { kind: "scroll", label: "Nach unten", direction: "down" });
});

test("pointer plan: search opens the global Alo search", () => {
  const steps = planMiraPointerSteps("Suche nach Push-Up Weltrekord");
  assert.deepEqual(steps[0], { kind: "search", label: "Suche", query: "Push-Up Weltrekord" });
});

test("pointer plan: normal chat text produces no steps", () => {
  assert.deepEqual(planMiraPointerSteps("Erkläre mir das Kreuzheben-Grundmuster"), []);
  assert.deepEqual(planMiraPointerSteps("Schreibe ein Gedicht über den Herbst"), []);
  assert.deepEqual(planMiraPointerSteps(""), []);
});

test("pointer overlay is mounted globally in the root layout", () => {
  const root = readFileSync(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
  assert.match(root, /MiraPointerOverlay/);
  assert.match(root, /setActiveMiraRouter/);
  const overlay = readFileSync(
    new URL("../src/components/mira/MiraPointerOverlay.tsx", import.meta.url),
    "utf8",
  );
  assert.match(overlay, /mira-pointer/);
  assert.match(overlay, /aria-live="polite"/);
  const superAi = readFileSync(
    new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
    "utf8",
  );
  assert.match(superAi, /MiraPointerActivityCard/);
  assert.match(superAi, /runMiraPointerPlan/);
});
