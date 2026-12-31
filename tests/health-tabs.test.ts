import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const health = readFileSync(
  new URL("../src/routes/_authenticated/health.tsx", import.meta.url),
  "utf8",
);

test("Alo Health nutzt echte Tabs mit voller ARIA-Verkabelung", () => {
  // Beide Design-Varianten: Tablist + 5 Tabs je Variante
  assert.equal(health.match(/role="tablist"/g)?.length, 2);
  assert.ok((health.match(/role="tab"/g)?.length ?? 0) >= 10);
  assert.equal(health.match(/role="tabpanel"/g)?.length, 10);
  for (const tab of ["heute", "aktivitaet", "schlaf", "fitness", "quellen"]) {
    assert.match(health, new RegExp(`aria-selected=\\{healthTab === "${tab}"\\}`), tab);
    assert.match(health, new RegExp(`aria-controls="health-panel-${tab}"`), tab);
    assert.match(health, new RegExp(`hidden=\\{healthTab !== "${tab}"\\}`), tab);
  }
  // Pfeiltasten-Bedienung (ARIA-Tabs-Muster)
  assert.match(health, /onKeyDown=\{handleHealthTabKeys\}/);
  assert.match(health, /ArrowRight/);
});

test("Tab-Panels sind bei Deep-Links und internen Sprüngen erreichbar", () => {
  // Hash beim Laden auswerten + auf hashchange reagieren
  assert.match(health, /window\.location\.hash\.replace\("#", ""\)/);
  assert.match(health, /addEventListener\("hashchange"/);
  // Interne Sprünge schalten das richtige Panel und scrollen ehrlich hin
  assert.match(health, /openHealthSection\("health-entry"\)/);
  assert.match(
    health,
    /scrollIntoView\(\{[\s\S]*?behavior: scrollMotion\(\),[\s\S]*?block: "start"/,
  );
  // Panels mit display-Utility werden trotzdem ausgeblendet
  assert.match(health, /health-tab-panel flex min-w-0 flex-col gap-5/);
});

test("Die Karten-Übersicht zeigt ausschließlich echte Messwerte", () => {
  assert.match(health, /HealthOverviewCards/);
  assert.match(health, /aria-label="Übersicht deiner Gesundheitsbereiche"/);
  // Echte Quellen: heutige Werte, 7-Tage-Durchschnitte, Streak aus profiles
  assert.match(health, /stepsToday=\{glanceSteps\}/);
  assert.match(health, /avgSteps=\{avgSteps\.average\}/);
  assert.match(health, /avgSleep=\{avgSleep\.average\}/);
  assert.match(health, /streak=\{streak\}/);
  // Kein erfundener Wert: fehlende Messwerte zeigen einen Strich, keine 0
  assert.match(health, /: "\u2014",/);
  for (const label of ["Heute", "Aktivität", "Schlaf", "Fitness", "Quellen"]) {
    assert.match(health, new RegExp(`label: "${label}"`));
  }
  // Jede Karte öffnet den zugehörigen Bereich per echtem Tab-Wechsel
  assert.match(health, /onClick=\{\(\) => onOpen\(card\.section\)\}/);
});

test("the Today entry form is compact without breaking its deep link or existing save path", () => {
  assert.match(health, /window\.location\.hash === "#health-entry"/);
  assert.match(health, /if \(sectionId === "health-entry"\) setEntryOpen\(true\)/);
  assert.match(
    health,
    /<details\s+id="health-entry"\s+className="alo-health-disclosure"\s+open=\{entryOpen\}/,
  );
  assert.equal((health.match(/\{entryPanel\}/g) ?? []).length, 2);
  assert.equal((health.match(/id="health-entry"/g) ?? []).length, 1);
  assert.match(health, /onClick=\{save\}/);
  assert.match(health, /<summary>Google Health Connect<\/summary>[\s\S]*?<HealthConnectPanel/);
  assert.match(health, /<summary>Smartwatch<\/summary>[\s\S]*?<SmartwatchPanel/);
});

test("Health tabs have one tab stop and share the hash update path", () => {
  for (const tab of ["heute", "aktivitaet", "schlaf", "fitness", "quellen"]) {
    assert.equal(
      health.match(new RegExp(`tabIndex=\\{healthTab === "${tab}" \\? 0 : -1\\}`, "g"))?.length,
      2,
    );
  }
  assert.match(health, /window\.history\.replaceState\(window\.history\.state, "",/);
  assert.match(health, /Object\.prototype\.hasOwnProperty\.call\(HEALTH_SECTION_TAB, sectionId\)/);
  assert.match(health, /event\.key === "Home"/);
  assert.match(health, /event\.key === "End"/);
});
