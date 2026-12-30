import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  aloPageIdentity,
  chatRowSummary,
  priorityTasks,
  progressState,
  searchArea,
} from "../src/lib/alo-ui";
import type { AloRecord } from "../src/lib/alo-store";
const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const task = (id: string, body: Record<string, unknown>, deleted = false): AloRecord => ({
  id,
  kind: "task",
  body,
  deleted,
  dirty: true,
  revision: 0,
  updatedAt: "2026-10-19T12:00:00Z",
});
test("route identity metadata records every module and training subpage parent", () => {
  assert.deepEqual(aloPageIdentity("/ai"), { title: "Mira", module: "Mira", back: "/" });
  assert.equal(aloPageIdentity("/chat").module, "Nexus");
  assert.equal(aloPageIdentity("/profile").title, "Einstellungen");
  assert.equal(aloPageIdentity("/workout/pushup").back, "/exercises");
  assert.equal(aloPageIdentity("/cali-workout/core").back, "/calisthenics");
  assert.equal(aloPageIdentity("/").back, null);
});
test("priority tasks prefer due dates, ignore done/deleted rows, and never mutate records", () => {
  const rows = [
    task("none", {}),
    task("future", { due: "2026-10-21T10:00:00Z" }),
    task("late", { due: "2026-10-18T10:00:00Z" }),
    task("done", { done: true }),
    task("deleted", {}, true),
    task("invalid", { due: "invalid" }),
  ];
  const original = JSON.stringify(rows);
  assert.deepEqual(
    priorityTasks(rows, 2).map((r) => r.id),
    ["late", "future"],
  );
  assert.equal(priorityTasks(rows, 0).length, 0);
  assert.equal(JSON.stringify(rows), original);
});
test("progress distinguishes loading, unavailable and unrecorded from a genuine recorded zero", () => {
  assert.equal(progressState(true, true, false, 0).label, "Wird geladen");
  assert.equal(progressState(false, false, false, 0).label, "Nicht verfügbar");
  assert.equal(progressState(false, true, false, 0).label, "Noch nicht erfasst");
  assert.deepEqual(progressState(false, true, true, 0), {
    value: "0",
    label: "Erfasst",
    measured: true,
  });
});
test("search filters include plans and notes without misclassifying other Alo content", () => {
  for (const source of ["Trainingsplan · privat", "Trainingsnotiz"])
    assert.equal(searchArea(source), "training");
  assert.equal(searchArea("Mira · Lokal"), "mira");
  assert.equal(searchArea("Nexus · Cloud"), "nexus");
  assert.equal(searchArea("Einstellungen"), "alo");
  assert.equal(searchArea("Sammlung"), "alo");
});
test("chat rows use the real latest timestamp and count only unread messages from other people", () => {
  const messages = [
    { content: "älter", user_id: "other", created_at: "2026-10-18T09:00:00Z" },
    { content: "neu", user_id: "other", created_at: "2026-10-19T09:00:00Z" },
    { content: "von mir", user_id: "me", created_at: "2026-10-19T10:00:00Z" },
  ];
  const original = JSON.stringify(messages);
  assert.equal(chatRowSummary(messages, "me", "2026-10-18T10:00:00Z").unread, 1);
  assert.equal(chatRowSummary(messages, "me").latest?.content, "von mir");
  assert.deepEqual(chatRowSummary([], "me"), { latest: null, unread: 0 });
  assert.equal(JSON.stringify(messages), original);
});
test("mobile UI has no persistent capture launcher, swipe hint, edge preview or source chip strip", () => {
  const workspace = read("components/alo/AloWorkspace.tsx");
  const shell = read("routes/_authenticated/route.tsx");
  assert.doesNotMatch(workspace, /className="alo-launcher"|className="alo-tabs"/);
  assert.doesNotMatch(shell, /alo-swipe-edge|Wischen: Nose/);
  assert.match(workspace, /alo-priority-cards/);
  assert.match(read("components/alo/MiraSources.tsx"), /aria-haspopup="dialog"/);
  assert.match(read("components/alo/RoomTools.tsx"), /Raumdetail auswählen/);
  const css = read("alo-mobile.css");
  assert.match(css, /\.sport-chat-composer[\s\S]*?position: static/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /--tw-translate-x: 0px !important/);
  assert.match(css, /--tw-translate-y: 0px !important/);
});
test("the inbox asks once per kind of chat; single previews stay exact and bounded", () => {
  const backend = read("lib/chat-backend.ts");
  const inbox = read("lib/nexus-inbox-cloud.ts");
  const ui = read("components/chat/LocalChatShell.tsx");
  assert.match(backend, /loadRoomPreview[\s\S]*?count: "exact", head: true/);
  assert.match(backend, /loadRoomPreview[\s\S]*?\.limit\(1\)/);
  assert.match(
    inbox,
    /latest:\$\{key\}\(content, created_at, user_id, attachment_url\), unread:\$\{key\}\(created_at\)/,
  );
  assert.match(inbox, /\.limit\(1, \{ referencedTable: "latest" \}\)/);
  assert.match(inbox, /\.neq\("unread\.user_id" as never, userId as never\)/);
  assert.match(inbox, /Math\.min\(4, chats\.length\)/);
  assert.doesNotMatch(ui, /loadRoomPreview|loadDmPreview/);
  assert.match(ui, /viewingConversation[\s\S]*?if \(viewingConversation\)/);
  assert.match(ui, /if \(!available\)/);
});
test("training focus is reversible and does not remove pause, correction or save logic", () => {
  const ui = read("routes/_authenticated/workout.$exerciseId.tsx");
  assert.match(ui, /data-training-focus=\{focused\}/);
  for (const action of [
    "Details anzeigen",
    "Fokusmodus",
    "Satz starten",
    "Fortsetzen",
    "Korrigieren −1",
    "Pausieren",
    "Satz speichern",
    "Teiltraining speichern",
  ])
    assert.ok(ui.includes(action), action);
  assert.match(ui, /alo-session-strip/);
});

test("Nexus keeps quick answers and message tools secondary and never invents a workout count", () => {
  const ui = read("components/chat/NexusComposer.tsx");
  const row = read("components/chat/NexusMessageRow.tsx");
  // Quick answers wait behind the plus, message tools behind hold, right-click or the keyboard.
  assert.match(ui, /const trayOpen = active && openScope === scope/);
  assert.match(ui, /\{trayOpen && \([\s\S]*?QUICK_REPLIES\.map/);
  assert.match(row, /nexusPress\(/);
  assert.match(row, /onContextMenu/);
  assert.doesNotMatch(row, /MoreVertical|<details/);
  assert.doesNotMatch(ui, /workoutShareTemplate\(todayReps \|\|/);
  assert.match(ui, /disabled=\{todayReps <= 0\}/);
  const home = readFileSync(
    new URL("../src/routes/_authenticated/index.tsx", import.meta.url),
    "utf8",
  );
  assert.match(home, /aria-label="Alo-Werkzeuge öffnen"/);
  assert.match(home, /aria-label="Überall suchen"/);
  assert.match(home, /to="\/areas"/);
  assert.match(home, /to="\/tools"/);
});

test("Alo retains its supplied brand assets in the document metadata after header removal", () => {
  // Alo 1.250: AloHeaderBrand war toter Code (nur von der entfernten SportAppHeader genutzt) —
  // die Marken-Assets leben weiter in public/ und den __root-Metadaten.
  let brandHeaderGone = false;
  try {
    read("components/AloHeaderBrand.tsx");
  } catch {
    brandHeaderGone = true;
  }
  assert.ok(brandHeaderGone, "AloHeaderBrand.tsx sollte als veralteter Header entfernt sein");
  assert.match(read("routes/__root.tsx"), /\/alo-brand\.jpg/);
  assert.match(read("routes/__root.tsx"), /\/alo-apple-touch-icon\.png/);
});

test("mobile review fixes preserve skill routing and constrain narrow controls without removing features", () => {
  const c = read("routes/_authenticated/calisthenics.tsx");
  assert.match(c, /to="\/cali-workout\/\$skillId"/);
  assert.match(c, /params=\{\{ skillId: dailyFocus\.skill\.id \}\}/);
  const css = read("alo-mobile.css");
  // Code and button share a line and wrap only where both do not fit.
  assert.match(
    read("routes/_authenticated/battle.index.tsx"),
    /battle-join-row[^"]*flex-wrap[\s\S]*?min-w-0/,
  );
  assert.match(css, /run-metric-value[\s\S]*?overflow-wrap: break-word/);
  assert.match(
    read("components/calisthenics/calisthenics.css"),
    /\.cali-skill-card \{[^}]*minmax\(0, 1fr\)[\s\S]*?\.cali-line \{[^}]*flex-wrap: wrap/,
  );
  assert.match(css, /min-width: 44px[\s\S]*?min-height: 44px/);
  // Two styles share a line where both fit; otherwise each takes the whole width.
  assert.match(
    readFileSync(new URL("../src/studio-appearance.css", import.meta.url), "utf8"),
    /\.studio-pair,\s*\.studio-palettes \{[^}]*minmax\(min\(100%, max\(9rem, 45%\)\), 1fr\)/,
  );
  const settings = read("routes/_authenticated/profile-page-impl.tsx");
  assert.match(settings, /SettingsCategoryGroups/);
  assert.match(settings, /<AppPageHeader\s+title=\{title\}/);
  assert.doesNotMatch(settings, /heading\.click\(\)/);
});

test("appearance settings use an allowlisted full-screen route with destination focus", () => {
  const settings = read("routes/_authenticated/profile-page-impl.tsx");
  const row = read("components/settings/SettingsCategoryRow.tsx");
  const route = read("routes/_authenticated/settings.$category.tsx");
  const registry = read("lib/profile-settings.ts");
  assert.match(registry, /id: "appearance"/);
  assert.match(row, /to="\/settings\/\$category"/);
  assert.match(route, /isProfileSettingsCategory\(params\.category\)/);
  assert.match(settings, /titleRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(settings, /heading\.click\(\)/);
});

test("the shared upper brand header is gone while app destinations remain in the home hub", () => {
  const layout = read("routes/_authenticated/route.tsx");
  const home = read("routes/_authenticated/index.tsx");
  const navigation = read("components/TopNav.tsx");
  assert.doesNotMatch(layout, /SportAppHeader|<TopNav\s*\/>/);
  assert.match(layout, /<AppNavigation\s*\/>/);
  assert.doesNotMatch(navigation, /alo-module-switcher/);
  const areaMenus = read("lib/home-app-menus.ts");
  for (const route of ["/ai", "/chat", "/exercises", "/profile", "/areas", "/tools"])
    assert.ok(home.includes(`"${route}"`), `home hub should retain ${route}`);
  for (const route of ["/health", "/programs", "/clubs"])
    assert.ok(areaMenus.includes(`to: "${route}"`), `Areas should retain ${route}`);
  assert.match(home, /Alo-Werkzeuge öffnen/);
  assert.match(home, /Überall suchen/);
});
