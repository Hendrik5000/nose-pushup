import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";

import { GTA6_GAME_FACTS, GTA6_VEHICLE_CLASSES, formatGta6Money } from "../src/lib/gta6-catalog";
import {
  GTA6_DEFAULT_HOME_STORAGE_KEY,
  GTA6_MISSION_STARTERS,
  GTA6_PROGRESS_STORAGE_KEY,
  addGta6Collectible,
  addGta6Marker,
  addGta6Mission,
  addGta6Money,
  addGta6VehicleHistory,
  createGta6Progress,
  loadGta6Progress,
  normalizeGta6Progress,
  recordGta6VehiclePurchase,
  removeGta6Marker,
  saveGta6Progress,
  scopeGta6Storage,
  setGta6StoryPercent,
  toggleGta6Collectible,
  toggleGta6Mission,
  toggleGta6Tuning,
} from "../src/lib/gta6-progress";
import { activeGta6MissableWarnings, groupGta6MissionsByChapter } from "../src/lib/gta6-checklists";
import { answerGta6Question, buildGta6Snapshot } from "../src/lib/gta6-assistant";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

test("GTA VI facts are pinned to officially announced values", () => {
  assert.equal(GTA6_GAME_FACTS.releaseDate, "2026-11-19");
  assert.match(GTA6_GAME_FACTS.sourceUrl, /^https:\/\/www\.rockstargames\.com\//);
  assert.match(GTA6_GAME_FACTS.officialSiteUrl, /^https:\/\/www\.rockstargames\.com\//);
  assert.match(GTA6_GAME_FACTS.setting, /Leonida/);
  assert.match(GTA6_GAME_FACTS.protagonists, /Lucia Caminos/);
});

test("money and vehicle classes are available", () => {
  assert.equal(GTA6_VEHICLE_CLASSES.length >= 5, true);
  assert.match(formatGta6Money(150000), /\$/);
});

test("progress store starts with mission starters and logs money", () => {
  const progress = createGta6Progress("2026-12-18T10:00:00.000Z");
  assert.equal(progress.missions.length, GTA6_MISSION_STARTERS.length);
  addGta6Money(progress, 5000, "Mission abgeschlossen", "2026-12-18T11:00:00.000Z");
  addGta6Money(progress, -1200, "Waffenhändler", "2026-12-18T12:00:00.000Z");
  assert.equal(progress.money, 3800);
  assert.equal(progress.moneyLog[0].reason, "Waffenhändler");
  assert.equal(progress.moneyLog.length, 2);
});

test("progress persists to storage and survives corrupt JSON", () => {
  const storage = fakeStorage();
  const progress = createGta6Progress();
  addGta6Money(progress, 250, "Straße", "2026-12-18T10:00:00.000Z");
  saveGta6Progress(storage, progress);
  assert.ok(storage.getItem(GTA6_PROGRESS_STORAGE_KEY));
  const loaded = loadGta6Progress(storage, "2026-12-18T10:00:00.000Z");
  assert.equal(loaded.money, 250);

  const broken = fakeStorage({ [GTA6_PROGRESS_STORAGE_KEY]: "{kein json" });
  assert.equal(loadGta6Progress(broken).missions.length, GTA6_MISSION_STARTERS.length);
  const empty = fakeStorage({ [GTA6_PROGRESS_STORAGE_KEY]: "[]" });
  assert.equal(loadGta6Progress(empty).missions.length, GTA6_MISSION_STARTERS.length);
});

test("GTA progress and start preference are isolated between Alo accounts", () => {
  const storage = fakeStorage();
  const first = scopeGta6Storage(storage, "account-a")!;
  const second = scopeGta6Storage(storage, "account-b")!;
  const progress = createGta6Progress();
  addGta6Money(progress, 250, "Test");
  saveGta6Progress(first, progress);
  first.setItem(GTA6_DEFAULT_HOME_STORAGE_KEY, "off");
  assert.equal(loadGta6Progress(first).money, 250);
  assert.equal(loadGta6Progress(second).money, 0);
  assert.equal(second.getItem(GTA6_DEFAULT_HOME_STORAGE_KEY), null);
  assert.equal(storage.getItem(GTA6_PROGRESS_STORAGE_KEY), null);
  const component = read("src/components/gta/Gta6Hub.tsx");
  assert.match(component, /if \(progress\) saveGta6Progress/);
});

test("normalizeGta6Progress repairs malformed entries", () => {
  const normalized = normalizeGta6Progress({
    money: "viel",
    storyPercent: 444,
    missions: [{ title: "  Test  " }, null, { title: "" }],
    garage: [{ name: "Auto", className: "Rakete", purchasePrice: -5 }],
    collectibles: [{ name: "Paket 1", found: "yes" }],
    markers: [{ label: "Hafen" }],
    moneyLog: [{ amount: 0 }, { amount: 10 }],
  });
  assert.equal(normalized.money, 0);
  assert.equal(normalized.storyPercent, 100);
  assert.equal(normalized.missions.length, 1);
  assert.equal(normalized.missions[0].title, "Test");
  assert.equal(normalized.garage[0].className, "Sonstiges");
  assert.equal(normalized.garage[0].purchasePrice, 0);
  assert.equal(normalized.collectibles[0].found, false);
  assert.equal(normalized.markers[0].category, "Eigener");
  assert.equal(normalized.moneyLog.length, 1);
});

test("garage tracks purchase, tuning and history", () => {
  const progress = createGta6Progress();
  recordGta6VehiclePurchase(
    progress,
    { name: "Kaito EV", className: "Sportwagen", price: 90000 },
    "2026-12-18T10:00:00.000Z",
  );
  assert.equal(progress.garage.length, 1);
  assert.equal(progress.garage[0].history[0].kind, "Gekauft");
  toggleGta6Tuning(progress, progress.garage[0].id, "Motor", "2026-12-18T11:00:00.000Z");
  assert.deepEqual(progress.garage[0].tuningDone, ["Motor"]);
  toggleGta6Tuning(progress, progress.garage[0].id, "Motor", "2026-12-18T12:00:00.000Z");
  assert.deepEqual(progress.garage[0].tuningDone, []);
  addGta6VehicleHistory(
    progress,
    progress.garage[0].id,
    "Repariert",
    "Kotflügel",
    "2026-12-18T13:00:00.000Z",
  );
  assert.deepEqual(
    progress.garage[0].history.map(({ kind }) => kind),
    ["Repariert", "Getunt", "Getunt", "Gekauft"],
  );
  assert.match(progress.garage[0].history[1].note, /Motor zurückgesetzt/);
});

test("missions, collectibles and markers can be managed", () => {
  const progress = createGta6Progress();
  const first = progress.missions[0];
  toggleGta6Mission(progress, first.id);
  assert.equal(progress.missions[0].done, true);
  addGta6Mission(progress, "Bugatti-Trade sichern", "Vice City");
  assert.equal(progress.missions[progress.missions.length - 1].title, "Bugatti-Trade sichern");

  addGta6Collectible(progress, "Paket Downtown", "Paket");
  toggleGta6Collectible(progress, progress.collectibles[0].id);
  assert.equal(progress.collectibles[0].found, true);

  addGta6Marker(progress, "Hafenkran", "Treffpunkt", "abends");
  assert.equal(progress.markers[0].label, "Hafenkran");
  removeGta6Marker(progress, progress.markers[0].id);
  assert.equal(progress.markers.length, 0);

  setGta6StoryPercent(progress, 150);
  assert.equal(progress.storyPercent, 100);
});

test("Alo reminders use inclusive display thresholds and disclose the evidence gap", () => {
  const progress = createGta6Progress();
  for (const percent of [0, 49, 50, 84, 85, 100, 49]) {
    setGta6StoryPercent(progress, percent);
    const warnings = activeGta6MissableWarnings(progress);
    assert.deepEqual(
      warnings.map((w) => w.threshold),
      [null, null, ...(percent >= 50 ? [50] : []), ...(percent >= 85 ? [85] : [])],
    );
    const answer = answerGta6Question(progress, "Was kann ich verpassen?").answer;
    assert.match(answer, /keine dauerhaft verpassbaren Inhalte belegt/);
    for (const threshold of [50, 85]) {
      assert.equal(answer.includes(`Alo-Erinnerung ab ${threshold} %`), percent >= threshold);
    }
  }
});

test("mission groups and missable warnings follow story progress", () => {
  const progress = createGta6Progress();
  toggleGta6Mission(progress, progress.missions[0].id);
  const groups = groupGta6MissionsByChapter(progress);
  assert.equal(groups.length >= 2, true);
  assert.equal(groups[0].open >= 0, true);

  const early = activeGta6MissableWarnings({ ...progress, storyPercent: 0 });
  assert.equal(
    early.some((warning) => warning.id === "unique-vehicles"),
    true,
  );
  assert.equal(
    early.some((warning) => warning.id === "endgame"),
    false,
  );

  const late = activeGta6MissableWarnings({ ...progress, storyPercent: 90 });
  assert.equal(
    late.some((warning) => warning.id === "endgame"),
    true,
  );
});

test("assistant answers from the saved progress", () => {
  const progress = createGta6Progress();
  addGta6Money(progress, 40000, "Überfall", "2026-12-18T10:00:00.000Z");
  assert.match(
    answerGta6Question(progress, "wie viel geld habe ich").answer,
    /40\.000|\$40,000|40/,
  );
  assert.match(answerGta6Question(progress, "welche missionen sind offen").answer, /Prolog/);
  assert.match(
    answerGta6Question(progress, "garage leer?").answer,
    /Garage ist leer|garage ist leer/i,
  );
  assert.match(
    answerGta6Question(progress, "was kann ich verpassen").answer,
    /Einzigartige Fahrzeuge/,
  );
  assert.match(answerGta6Question(progress, "hilfe").answer, /Geld/);
  assert.match(buildGta6Snapshot(progress), /Story: 0 %/);
  const mira = read("src/components/mira/MiraLocal.tsx");
  assert.match(mira, /answerGta6Question/);
  assert.match(mira, /PlaceExplorer/);
  assert.doesNotMatch(mira, /navigator\.clipboard|fetch\(/);
});

test("the gta6 route uses the new sidebar section and an inofficial disclaimer", () => {
  const route = read("src/routes/_authenticated/gta6.tsx");
  assert.match(route, /<AloPageSidebar active="gta6">/);
  const hub = read("src/components/gta/Gta6Hub.tsx");
  assert.match(hub, /GTA VI/);
  assert.match(hub, /Inoffizielles Fan-Projekt/);
  assert.match(hub, /keine Verbindung zu Rockstar Games/);
});

test("the GTA hub retains its explicit route and no longer changes Alo's start page", () => {
  const layout = read("src/routes/_authenticated/route.tsx");
  assert.equal(GTA6_DEFAULT_HOME_STORAGE_KEY, "gta6-hub-default-home");
  assert.match(layout, /getAloStartRedirect\(location.pathname\)/);
  assert.match(layout, /redirect\(\{ href: entry, replace: true \}\)/);
  const home = read("src/components/gta/Gta6Home.tsx");
  assert.doesNotMatch(home, /saveAloStartPage|Klassische Startseite/);
  assert.match(home, /<Gta6Import/);
});

test("the sidebar lists all hub sections and existing Alo apps", () => {
  const sidebar = read("src/components/alo/AloPageSidebar.tsx");
  assert.match(sidebar, /"mira" \| "nexus" \| "health" \| "gta6" \| "settings"/);
  assert.match(sidebar, /name: "GTA VI Hub"/);
  assert.match(sidebar, /href: "\/gta6#garage"/);
  assert.match(sidebar, /href: "\/gta6#missions"/);
  assert.match(sidebar, /href: "\/gta6#map"/);
  assert.match(sidebar, /href: "\/gta6#collections"/);
  assert.match(sidebar, /href: "\/gta6#news"/);
  assert.match(sidebar, /href: "\/ai#gta"/);
  assert.match(sidebar, /href: "\/ai"/);
  assert.match(sidebar, /href: "\/chat"/);
  assert.match(sidebar, /href: "\/health"/);
});

test("the hub embeds no external or Rockstar assets", () => {
  const files = [
    "src/components/gta/Gta6Hub.tsx",
    "src/components/gta/Gta6Home.tsx",
    "src/components/gta/Gta6Garage.tsx",
    "src/components/gta/Gta6Missions.tsx",
    "src/components/gta/Gta6MapPanel.tsx",
    "src/components/gta/Gta6Collections.tsx",
    "src/components/gta/Gta6News.tsx",
    "src/components/mira/MiraLocal.tsx",
  ];
  for (const file of files) {
    const content = read(file);
    assert.doesNotMatch(content, /<img/);
    assert.doesNotMatch(content, /<iframe/);
    assert.doesNotMatch(content, /background-image/);
  }
  const news = read("src/components/gta/Gta6News.tsx");
  assert.match(news, /href=\{GTA6_GAME_FACTS\.sourceUrl\}/);
  const source = new URL(GTA6_GAME_FACTS.sourceUrl);
  assert.equal(source.hostname, "www.rockstargames.com");
  assert.match(source.pathname, /\/newswire(?:\/|$)/);
  assert.match(news, /Inoffiziel/);
});

test("Leonida search presents compact disclosure rows and shares the GTA-context Mira link", () => {
  const hub = read("src/components/gta/Gta6Hub.tsx");
  const explorer = read("src/components/gta/PlaceExplorer.tsx");
  const map = read("src/components/gta/Gta6MapPanel.tsx");
  const styles = read("src/components/gta/hub.css");
  assert.match(hub, /to="\/ai" hash="gta"/);
  assert.match(hub, /filter\(\(entry\) => entry.id !== "assistant"\)/);
  assert.match(styles, /nav\.alo-gta-compact-nav\[aria-label\] \{[^}]*flex-wrap: nowrap/);
  assert.match(explorer, /aria-label="Ortskategorie filtern"/);
  assert.match(explorer, /<summary className="place-row">/);
  assert.match(explorer, /aria-label=\{place.name \+ " bei Rockstar Games/);
  assert.match(explorer, /inMira[\s\S]*?href=\{"\/gta6#map\?place="/);
  assert.match(map, /<details className="alo-gta-marker-fold">/);
});

test("GTA home shows actual ratios without fabricating a zero for missing totals", () => {
  const view = read("src/components/gta/Gta6Home.tsx");
  const styles = read("src/components/gta/gta-overview.css");
  assert.match(view, /progress\.storyPercent \/ 100/);
  assert.match(
    view,
    /progress\.collectibles\.length \? found \/ progress\.collectibles\.length : null/,
  );
  assert.match(view, /data-ratio=\{progress \?\? "unavailable"\}/);
  assert.match(view, /<details[^>]*>\s*<AloDisclosureSummary title="Geld buchen"\s*\/>/);
  const disclosure = read("src/components/alo/AloDisclosureSummary.tsx");
  assert.match(disclosure, /<summary\b/);
  assert.match(disclosure, /\{title\}/);
  assert.match(styles, /prefers-reduced-motion: no-preference[\s\S]*?gta-overview-fill/);
});
