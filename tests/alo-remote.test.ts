import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("Alo-Fernbedienung Phase 1 ist ehrlich dokumentiert: SQL-Definition + OS-Grenze", () => {
  const doc = read("docs/alo-fernbedienung.md");
  // Owner-Schritt: fertige SQL-Definition für die manuell anzulegende Tabelle
  assert.match(doc, /create table if not exists public\.device_commands/);
  assert.match(doc, /enable row level security/);
  assert.match(doc, /auth\.uid \(\) = user_id/);
  assert.match(doc, /references auth\.users \(id\) on delete cascade/);
  // Ehrlichkeit: die Web-Plattform-Grenze wird benannt, nicht verschwiegen
  assert.match(doc, /OS-Bildschirm/);
  assert.match(doc, /keine Eingaben in andere Ger\u00e4te/);
});

test("Die Befehls-Allowlist enthält nur echte Alo-Routen", () => {
  const lib = read("src/lib/alo-remote.ts");
  assert.match(lib, /export const ALO_REMOTE_ROUTES = \[/);
  assert.match(lib, /export function isAloRemoteRoute/);
  const routeTree = read("src/routeTree.gen.ts");
  const routes = [...lib.matchAll(/route: "(\/[a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(routes.length >= 12, `Allowlist zu kurz: ${routes.length}`);
  for (const route of routes) {
    assert.match(routeTree, new RegExp(`path: '${route.replace(/\//g, "\\/")}'`));
  }
  // Ausführung validiert und navigiert echt (kein Fake)
  assert.match(lib, /window\.location\.assign\(route\)/);
  assert.match(lib, /!isAloRemoteRoute\(route\)[\s\S]{0,40}?return false/);
  // Geräte-Identität: stabile ID + ehrliche Erkennung aus dem echten User-Agent
  assert.match(lib, /alo-remote-device-id/);
  assert.match(lib, /alo-remote-device-label/);
  assert.match(lib, /crypto\.randomUUID/);
  assert.match(lib, /"iPhone"/);
  assert.match(lib, /"Windows-PC"/);
});

test("Alle Fernbedienungs-Serverfunktionen sind auth-pflichtig und entgracen fehlende Tabelle", () => {
  const fns = read("src/lib/remote.functions.ts");
  for (const name of [
    "registerRemoteDevice",
    "listRemoteDevices",
    "sendRemoteCommand",
    "claimRemoteCommands",
  ]) {
    assert.match(fns, new RegExp(`export const ${name} = createServerFn`));
  }
  assert.equal(fns.split("requireSupabaseAuth").length >= 5, true);
  // Ehrlicher Fehlertext: fehlende Tabelle -> available: false (PostgREST 42P01)
  assert.match(fns, /"42P01"/);
  assert.equal(fns.split("available: false").length >= 5, true);
  // Befehl: pending eingetragen, nach Abholung auf done gesetzt
  assert.match(fns, /status: "pending"/);
  assert.match(fns, /status: "done"/);
  // Push mit Deep-Link geht zusätzlich raus (bestehende sendPushNotification)
  assert.match(fns, /sendPushNotification\(context\.userId/);
  assert.match(fns, /url: data\.route/);
});

test("Das Panel erklärt die Grenze und zeigt den Hinweis bei nicht bestätigter Verfügbarkeit", () => {
  const panel = read("src/components/alo/RemoteControlPanel.tsx");
  assert.match(panel, /RemoteControlPanel/);
  assert.match(panel, /Alo-Fernbedienung ist gerade nicht verfügbar/);
  assert.doesNotMatch(panel, /device_commands existiert noch nicht/);
  // Ehrliche Beschreibung: Alo wird gesteuert, nicht das Betriebssystem
  assert.match(panel, /Betriebssystem/);
  // Fehlzustand als Status, nicht als stummer Leerzustand
  assert.match(panel, /role="status"/);
  // Bedienbarkeit: Touch-Ziele >= 44px, echter Versand
  assert.equal(panel.split("min-h-11").length >= 4, true);
  assert.match(panel, /sendRemoteCommand\(\{ data: \{ deviceId: targetId, route \} \}\)/);
});

test("AloWorkspace empfängt Befehle im Vordergrund und räumt seine Listener auf", () => {
  const workspace = read("src/components/alo/AloWorkspace.tsx");
  assert.match(
    workspace,
    /registerRemoteDevice\(\{ data: \{ deviceId, label: remoteDeviceDisplayName\(\) \} \}\)/,
  );
  assert.match(workspace, /claimRemoteCommands\(\{ data: \{ deviceId \} \}\)/);
  assert.match(workspace, /document\.visibilityState !== "visible"/);
  assert.match(workspace, /REMOTE_COMMAND_POLL_MS/);
  assert.match(workspace, /applyRemoteOpenCommand\(next\)/);
  assert.match(workspace, /removeEventListener\("focus", claim\)/);
  assert.match(workspace, /removeEventListener\("visibilitychange", claim\)/);
  // Das Panel ist im Profil unter Erinnerungen erreichbar
  const profile = read("src/routes/_authenticated/profile-page-impl.tsx");
  assert.match(
    profile,
    /import \{ RemoteControlPanel \} from "@\/components\/alo\/RemoteControlPanel"/,
  );
  assert.match(profile, /title="Alo-Fernbedienung"[\s\S]{0,200}<RemoteControlPanel/);
});
