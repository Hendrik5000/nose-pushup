import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import {
  assertPersonalActionAllowed,
  computePersonalActionGrants,
  installMiraPersonalApp,
  listMiraPersonalApps,
  miraPersonalAppRecordId,
  removeMiraPersonalApp,
  runMiraPersonalAppAction,
} from "../src/lib/mira-personal-apps";
import { validateMarketplaceAuthoredManifest } from "../src/lib/marketplace-authoring";
import { MARKETPLACE_AUTHOR_ACTIONS } from "../src/lib/marketplace";

const VALID_MANIFEST = {
  schemaVersion: 1,
  name: "Trainingsstart",
  description: "Öffnet den vorhandenen Trainingsbereich.",
  icon: "training",
  blocks: [
    { type: "heading", text: "Los geht's" },
    { type: "paragraph", text: "Öffne eine vorhandene Alo-Seite." },
    { type: "action", label: "Trainingsprogramme", actionId: "route:/programs" },
  ],
};

test("personal installs stay honest without a user or session", () => {
  assert.deepEqual(listMiraPersonalApps(""), []);
  removeMiraPersonalApp("", "session-1");
  removeMiraPersonalApp("user-1", "  ");
  assert.equal(miraPersonalAppRecordId("session-1"), "mira-personal-app:session-1");
  assert.throws(() => installMiraPersonalApp("", "session-1"), /Bitte zuerst anmelden/);
});

test("personal grants contain exactly the declared, registered host actions", () => {
  const first = MARKETPLACE_AUTHOR_ACTIONS[0];
  const second = MARKETPLACE_AUTHOR_ACTIONS[1];
  assert.ok(first && second, "the host registry provides at least two author actions");
  const manifest = validateMarketplaceAuthoredManifest({
    schemaVersion: 1,
    name: "Ziele",
    description: "Zwei registrierte Alo-Ziele.",
    icon: "training",
    blocks: [
      { type: "heading", text: "Los" },
      { type: "action", label: first.label, actionId: first.id },
      { type: "action", label: second.label, actionId: second.id },
    ],
  });
  assert.deepEqual(computePersonalActionGrants(manifest), [first.id, second.id]);
  assert.deepEqual(computePersonalActionGrants(VALID_MANIFEST), ["route:/programs"]);
});

test("assertPersonalActionAllowed enforces declared, granted and registered actions", () => {
  const app = {
    manifest: validateMarketplaceAuthoredManifest(VALID_MANIFEST),
    grantedActionIds: ["route:/programs"],
  };
  const registered = assertPersonalActionAllowed(app, "route:/programs");
  assert.equal(registered.id, "route:/programs");
  assert.equal(registered.action.type, "navigate");
  assert.throws(
    () => assertPersonalActionAllowed(app, "route:/games"),
    /gehört nicht zu dieser App/,
  );
  assert.throws(
    () => assertPersonalActionAllowed({ ...app, grantedActionIds: [] }, "route:/programs"),
    /nicht freigegeben/,
  );
  assert.throws(() => assertPersonalActionAllowed(app, null), /Ungültige Aktion/);
  assert.throws(() => assertPersonalActionAllowed(app, "  "), /Ungültige Aktion/);
});

test("runMiraPersonalAppAction blocks without a stored personal app", () => {
  assert.throws(
    () => runMiraPersonalAppAction("user-1", "missing-session", "route:/programs"),
    /nicht gefunden oder wurde entfernt/,
  );
});

test("the draft preview offers a personal install with explicit confirmation", () => {
  const preview = readFileSync(
    resolve(process.cwd(), "src/components/marketplace/MiraMarketplaceDraftPreview.tsx"),
    "utf8",
  );
  assert.match(preview, /installConfirming/);
  assert.match(preview, /installing/);
  assert.match(preview, /Persönlich installieren …/);
  assert.match(preview, /Persönlich installieren/);
  assert.match(preview, /Workspace-Sync aktiv ist/);
  assert.match(preview, /Ja, persönlich installieren/);
  assert.match(preview, /nicht im Marketplace/);
});

test("the marketplace page lists personal installs and stays creator-only", () => {
  const panel = readFileSync(
    resolve(process.cwd(), "src/components/mira/MiraPersonalAppsPanel.tsx"),
    "utf8",
  );
  assert.match(panel, /listMiraPersonalApps/);
  assert.match(panel, /getMiraPersonalApp/);
  assert.match(panel, /runMiraPersonalAppAction/);
  assert.match(panel, /dispatchMarketplaceHostAction/);
  assert.match(panel, /<DialogContent className=.*100dvh/);
  assert.match(panel, /<DialogTitle/);
  assert.match(panel, /describeMarketplaceFunctionality\(openApp\.manifest\)/);
  assert.match(panel, /<header className="flex items-start gap-4 pr-12 lg:pr-0">/);
  assert.match(panel, /Meine Apps/);
  assert.doesNotMatch(panel, /className="mt-3 border-t border-border\/60 pt-3"/);
  assert.match(panel, /removeMiraPersonalApp/);
  assert.match(panel, /Workspace-Sync/);
  assert.match(panel, /im öffentlichen Marketplace veröffentlicht/);
  const route = readFileSync(resolve(process.cwd(), "src/routes/marketplace.tsx"), "utf8");
  assert.match(route, /getMiraPersonalAppSessionIdFromHash\(window\.location\.hash\)/);
  assert.match(route, /initialOpenSessionId=\{initialOpenMiraAppSessionId\}/);
});

test("personal app removal explains Workspace-Sync effects accurately", () => {
  const panel = readFileSync(
    resolve(process.cwd(), "src/components/mira/MiraPersonalAppsPanel.tsx"),
    "utf8",
  );
  assert.match(
    panel,
    /Die App und ihre lokalen Eingabeprotokolle werden auf diesem Gerät gelöscht/,
  );
  assert.match(panel, /Bei aktiviertem Workspace-Sync kann die App-Entfernung/);
  assert.match(panel, /eigenen Geräte übertragen werden/);
  assert.match(
    panel,
    /Deren lokal gespeicherte\s+Eingabeprotokolle werden dadurch nicht gelöscht/,
  );
  assert.doesNotMatch(panel, /Andere Geräte werden nicht verändert/);
});

test("the Mira page wires the personal install flow without auto-publishing", () => {
  const page = readFileSync(resolve(process.cwd(), "src/components/mira/SuperAiPage.tsx"), "utf8");
  assert.match(page, /installMiraPersonalApp/);
  assert.match(page, /requestMarketplaceInstallConfirmation/);
  assert.match(page, /confirmMarketplaceInstall/);
  assert.match(page, /onAskInstall=\{requestMarketplaceInstallConfirmation\}/);
  assert.match(page, /onConfirmInstall=\{confirmMarketplaceInstall\}/);
  assert.match(page, /onCancelInstall=\{\(\) => setMarketplaceInstallConfirmOpen\(false\)\}/);
  assert.match(page, /await navigate\(\{/);
  assert.match(page, /if \(installed\) \{\s*toast\.error\(/);
  assert.match(page, /else if \(activeIdRef\.current === submissionSessionId\)/);
  assert.match(
    page,
    /wurde gespeichert, aber nicht automatisch geöffnet\. Du findest sie unter „Meine Mira-Apps“ im Marketplace\./,
  );
  assert.match(page, /to: "\/marketplace"/);
  assert.match(page, /openMiraApp=/);
});

test("the personal app store stays separate from the admin draft store", () => {
  const lib = readFileSync(resolve(process.cwd(), "src/lib/mira-personal-apps.ts"), "utf8");
  assert.match(lib, /target === "mira-personal-app"/);
  assert.match(lib, /target: "mira-personal-app"/);
  assert.match(lib, /MARKETPLACE_MAX_LOCAL_INSTALLS/);
  assert.match(lib, /validateMarketplaceAuthoredManifest/);
  assert.match(lib, /getMarketplaceAuthorAction/);
});
