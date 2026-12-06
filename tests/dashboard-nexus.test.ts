import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Die Nexus-Vorschau nutzt exakt dieselbe echte Logik wie der Arbeitsbereich", () => {
  const card = read("src/components/DashboardNexusCard.tsx");
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  // Dieselbe Kette: Präferenzen → Favoriten-Räume → Nachrichten → Unread-Aggregation
  assert.match(card, /loadChatPrefs\(userId\)/);
  assert.match(
    card,
    /loadRoomsForUser\(userId\)\)\.filter\(\(room\) =>\s*\n?\s*prefs\.favoriteRoomIds\.includes\(room\.id\)/,
  );
  assert.match(
    card,
    /loadMessages\(userId, \{\s*\n?\s*kind: "room",\s*\n?\s*id: room\.id,\s*\n?\s*\}\)/,
  );
  assert.match(card, /aggregateUnread\(/);
  // Die Kette existiert auch im Arbeitsbereich — eine Logik, keine zweite Wahrheit
  assert.match(workspace, /loadRoomsForUser\(userId\)\).filter/);
  assert.match(workspace, /aggregateUnread/);
  // Vorschau nur aus der echten letzten Nachricht, sauber gekürzt
  assert.match(card, /target\.messages\.at\(-1\)\?\.content/);
  assert.match(card, /PREVIEW_MAX - 1\)}…/);
  //available-Check bleibt hart (kein stiller Fake bei Ausfall)
  assert.match(card, /if \(!available\) throw new Error\("Raum derzeit nicht verfügbar"\)/);
});

test("Ehrliche Zustände: keine Favoriten, nichts ungelesen, Ausfall — plus ehrliche Zähl-Grenze", () => {
  const card = read("src/components/DashboardNexusCard.tsx");
  assert.match(card, /Noch keine Favoriten-Räume\./);
  assert.match(card, /Keine ungelesenen Nachrichten in deinen Favoriten-Räumen\./);
  assert.match(card, /Nexus derzeit nicht erreichbar/);
  assert.match(card, /letzten bis zu 200 Nachrichten/);
  assert.match(card, /role="status"/);
  // Klickweg in den echten Chat
  assert.match(card, /to="\/chat"/);
});

test("Die ungelesene Gesamtzahl umfasst alle Favoriten, nicht nur die vier Vorschau-Räume", () => {
  const card = read("src/components/DashboardNexusCard.tsx");
  assert.match(
    card,
    /const unreadCount = aggregated\.targets\.reduce\(\(sum, target\) => sum \+ target\.unread, 0\)/,
  );
  assert.match(card, /setTotalUnread\(unreadCount\)/);
  assert.match(card, /\.slice\(0, SHOWN_ROOMS\)/);
  assert.doesNotMatch(card, /previews\.reduce/);
});

test("Widget ist im Katalog, im Dashboard und im Layout-Pin verdrahtet", () => {
  const layout = read("src/lib/dashboard-layout.ts");
  assert.match(layout, /id: "nexus"/);
  assert.match(layout, /Favoriten-Räumen/);
  const dashboard = read("src/components/TrainingDashboard.tsx");
  assert.match(
    dashboard,
    /import \{ DashboardNexusCard \} from "@\/components\/DashboardNexusCard"/,
  );
  assert.match(dashboard, /case "nexus":/);
  assert.match(dashboard, /<DashboardNexusCard userId=\{userId\} \/>/);
  const layoutTest = read("tests/dashboard-layout.test.ts");
  assert.match(layoutTest, /"nexus",/);
});
