import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const miraPage = read("components/mira/SuperAiPage.tsx");
const draftPreview = read("components/marketplace/MiraMarketplaceDraftPreview.tsx");
const appCatalog = read("components/marketplace/MarketplaceAppCatalog.tsx");
const customApps = read("components/marketplace/MarketplaceCustomApps.tsx");
const appViewer = read("components/marketplace/MarketplacePublishedAppViewer.tsx");
const marketplaceRoute = read("routes/marketplace.tsx");
const iconRegistry = read("components/marketplace/MarketplaceIcon.tsx");
const chatIntent = read("lib/marketplace-chat-intent.ts");
const authoring = read("lib/marketplace-authoring.ts");
const marketplaceReply = read("lib/mira-marketplace-reply.ts");
const manifestRenderer = read("components/marketplace/MarketplaceManifestView.tsx");
const computerUse = read("lib/mira-computer-use.ts");

test("Alo apps are authored from ordinary Mira chat messages without a separate builder", () => {
  assert.doesNotMatch(miraPage, /MarketplaceMiraAuthoring/);
  assert.equal(
    existsSync(
      new URL("../src/components/marketplace/MarketplaceMiraAuthoring.tsx", import.meta.url),
    ),
    false,
  );
  assert.match(miraPage, /classifyMarketplaceChatIntent/);
  assert.match(miraPage, /await checkMarketplaceAdmin\(\)/);
  assert.match(
    miraPage,
    /if \(marketplaceIntent === "edit-published"\) \{\s*try \{\s*hasMarketplaceAdminAccess = isMarketplaceAdminAccessGranted\(\s*await checkMarketplaceAdmin\(\),?\s*\)/,
  );
  assert.match(
    miraPage,
    /if \(marketplaceIntent !== "edit-published" \|\| hasMarketplaceAdminAccess\)/,
  );
  assert.match(
    miraPage,
    /Non-admins may discuss ideas and create local drafts, but cannot edit published apps or publish/,
  );
  assert.match(miraPage, /const requestMarketplacePublishConfirmation = async \(\) =>/);
  assert.match(miraPage, /if \(!allowed\)/);
  assert.match(miraPage, /generateMarketplaceManifestDraft\(/);
  assert.match(miraPage, /role: "user", content: text/);
  assert.match(miraPage, /previousManifest/);
  assert.match(miraPage, /MiraMarketplaceDraftPreview/);
  assert.match(miraPage, /confirmed: true as const/);
  assert.match(
    miraPage,
    /if \(\s*!draft\s*\|\|\s*!isActiveMarketplaceDraft\(draft\)\s*\|\|\s*!marketplacePublishConfirmationOpen\s*\|\|\s*isPublishingMarketplaceApp\s*\)\s*return/,
  );
  assert.match(
    miraPage,
    /buildMiraMarketplaceAppCreationReply\(\s*manifest,\s*attachments\.length > 0,?\s*\)/,
  );
  assert.doesNotMatch(
    customApps,
    /ADMIN-APP-BUILDER|Was soll die App tun\?|Mit Mira entwerfen|Mit Mira bearbeiten/,
  );
  assert.doesNotMatch(customApps, /generateMarketplaceManifestDraft/);
  assert.match(customApps, /Widerrufen …/);
  assert.match(customApps, /Erneut laden/);
  assert.match(
    marketplaceRoute,
    /<MarketplaceCustomApps userId=\{userId\} isAdmin=\{isMarketplaceAdmin\}/,
  );
});

test("the local chat preview uses the fixed manifest renderer and inline explicit publication confirmation", () => {
  assert.match(
    draftPreview,
    /<MarketplaceManifestView key=\{JSON\.stringify\(manifest\)\} manifest=\{manifest\} preview \/>/,
  );
  assert.match(draftPreview, /describeMarketplaceAuthoredPermissions\(manifest\)/);
  assert.match(draftPreview, /role="group"/);
  assert.match(draftPreview, /Ja, veröffentlichen/);
  assert.match(draftPreview, /Persönliche Vorschau · nicht im Marketplace veröffentlicht/);
  assert.match(draftPreview, /Dialog open=\{previewOpen\} onOpenChange=\{setPreviewOpen\}/);
  assert.match(draftPreview, /Vollbild-Vorschau öffnen/);
  const previewTrigger = draftPreview.match(
    /<DialogTrigger asChild>([\s\S]*?)<\/DialogTrigger>/,
  )?.[1];
  assert.ok(previewTrigger, "Der Vorschauaufruf muss ein zugänglicher Dialogauslöser sein.");
  assert.match(previewTrigger, /min-h-11/);
  const fullScreenPreview = draftPreview.match(/<DialogContent\b[\s\S]*?<\/DialogContent>/)?.[0];
  assert.ok(fullScreenPreview, "Der Entwurf muss eine echte Vollbildvorschau öffnen können.");
  assert.match(fullScreenPreview, /!h-\[100dvh\].*!w-screen.*!max-w-none/);
  assert.match(read("components/marketplace/MarketplaceAppSurface.tsx"), /safe-area-inset-bottom/);
  assert.match(fullScreenPreview, /safe-area-inset-right/);
  assert.match(fullScreenPreview, /safe-area-inset-top/);
  assert.match(fullScreenPreview, /\[&>button\]:!min-h-11.*\[&>button\]:!min-w-11/);
  assert.match(fullScreenPreview, /<DialogTitle/);
  assert.match(fullScreenPreview, /Noch nicht installiert oder veröffentlicht/);
  assert.match(fullScreenPreview, /Eingaben[\s\S]*?nicht dauerhaft gespeichert/);
  assert.match(fullScreenPreview, /<MarketplaceAppSurface/);
  assert.match(
    fullScreenPreview,
    /<MarketplaceManifestView[\s\S]*?manifest=\{manifest\}[\s\S]*?preview[\s\S]*?immersive/,
  );
  assert.match(fullScreenPreview, /DialogDescription className="sr-only"/);
  assert.doesNotMatch(fullScreenPreview, /Persönliche App-Vorschau|Funktionsumfang|Feste Aktionen/);
  assert.doesNotMatch(
    fullScreenPreview,
    /localStorageScope|checklistStorageScope|canRunActions=\{true\}|onAction=/,
  );
});

test("Mira authoring shows only a validated structured manifest as the local chat preview", () => {
  assert.match(authoring, /extractTrailingMarketplaceJson/);
  assert.match(authoring, /applySafeMiraIconFallback\(parsed, fallbackIcon\)/);
  assert.match(authoring, /return validateMarketplaceAuthoredManifest\(draft\)/);
  assert.match(
    authoring,
    /return validateMarketplaceAuthoredManifest\(tidyMiraManifest\(draft\)\)/,
    "a corrected draft has to pass the same strict check",
  );
  const localTemplateSource = read("lib/mira-local-app-template.ts");
  assert.match(miraPage, /buildLocalMiraAppTemplate\(text\)/);
  assert.equal(
    localTemplateSource.match(/return validateMarketplaceAuthoredManifest\(/g)?.length,
    3,
  );
  assert.match(miraPage, /manifest = await generateMarketplaceManifestDraft\(/);
  assert.match(miraPage, /text\.trim\(\) === MIRA_LOCAL_GAME_STARTER_PROMPT/);
  assert.match(miraPage, /!localTemplate\?\.game/);
  const manifestIndex = miraPage.indexOf("manifest = await generateMarketplaceManifestDraft(");
  const previewStateIndex = miraPage.indexOf(
    "setMarketplaceDraft(nextMarketplaceDraft)",
    manifestIndex,
  );
  assert.ok(manifestIndex >= 0 && previewStateIndex > manifestIndex);
  assert.match(miraPage, /miraMarketplaceDraftRecordId\(submissionDraftId\)/);
  assert.match(miraPage, /target: "mira-marketplace"/);
  assert.match(draftPreview, /Umbenennen/);
  assert.match(draftPreview, /Persönliche Vorschau · nicht im Marketplace veröffentlicht/);
  assert.match(
    draftPreview,
    /<MarketplaceManifestView key=\{JSON\.stringify\(manifest\)\} manifest=\{manifest\} preview \/>/,
  );
});

test("checklist preview explains local saving and resets progress when its content changes", () => {
  assert.match(manifestRenderer, /marketplaceChecklistContentSignature\(title, items\)/);
  assert.match(manifestRenderer, /contentSignature/);
  assert.match(manifestRenderer, /Dein Abhakstand wird auf diesem Gerät gespeichert/);
  assert.match(manifestRenderer, /Der Abhakstand dieser Vorschau wird nicht gespeichert/);
  assert.match(manifestRenderer, /loadedScope !== contentScope/);
  assert.match(manifestRenderer, /className="flex min-h-11 cursor-pointer items-center/);
});

test("checklist storage failures are disclosed without overwriting after a read error", () => {
  assert.match(manifestRenderer, /setLoadedFromStorage\(true\)/);
  assert.match(
    manifestRenderer,
    /setStorageError\(\s*"Der gespeicherte Abhakstand konnte nicht geladen werden/,
  );
  assert.match(
    manifestRenderer,
    /if \(!storageScope \|\| loadedScope !== contentScope \|\| !loadedFromStorage\) return;/,
  );
  assert.match(
    manifestRenderer,
    /setStorageError\(\s*"Dein Abhakstand konnte nicht gespeichert werden/,
  );
  assert.match(
    manifestRenderer,
    /Änderungen bleiben nur erhalten, solange diese Ansicht geöffnet ist/,
  );
  assert.match(manifestRenderer, /Dein Abhakstand wird auf diesem Gerät geladen/);
  assert.match(manifestRenderer, /storageNoticeHasError/);
});

test("renaming a Mira app draft updates the visible manifest only after local persistence succeeds", () => {
  const renameStart = miraPage.indexOf("onRename={(name) => {");
  const renameEnd = miraPage.indexOf("\n                        }}", renameStart);
  assert.ok(renameStart >= 0 && renameEnd > renameStart);
  const renameHandler = miraPage.slice(renameStart, renameEnd);
  assert.ok(
    renameHandler.indexOf("putAlo(") < renameHandler.indexOf("setMarketplaceDraft(nextDraft)"),
  );
});

test("Mira game requests render a directly playable local quiz instead of a generic info app", () => {
  assert.match(chatIntent, /GAME_WORD/);
  assert.match(chatIntent, /GAME_WORD\.test\(message\)/);
  assert.match(miraPage, /buildMiraMarketplaceAppCreationReply/);
  assert.match(marketplaceReply, /describeMarketplaceFunctionality\(manifest\)/);
  assert.match(manifestRenderer, /MarketplaceQuizGameView/);
  assert.match(manifestRenderer, /game\.questions\.map/);
  assert.match(manifestRenderer, /Noch einmal spielen/);
  assert.match(manifestRenderer, /role="status" aria-live="polite"/);
  assert.match(manifestRenderer, /aria-disabled=\{answered\}/);
  assert.match(manifestRenderer, /aria-atomic="true"/);
  assert.match(appViewer, /getMarketplaceAuthoredActions\(checked\.manifest\)\.length > 0/);
  assert.match(appViewer, /keine zusätzlichen Alo-Berechtigungen/);
});

test("successful personal installation hands off directly to a full-screen personal app", () => {
  const personalAppsPanel = read("components/mira/MiraPersonalAppsPanel.tsx");
  assert.match(miraPage, /to: "\/marketplace"/);
  assert.match(miraPage, /hash: `openMiraApp=/);
  assert.match(marketplaceRoute, /getMiraPersonalAppIdFromHash\(window\.location\.hash\)/);
  assert.match(marketplaceRoute, /initialOpenAppId=\{initialOpenMiraAppId\}/);
  assert.match(miraPage, /planMiraPointerSteps\(userContent,\s*listMiraPersonalApps\(userId\)\)/);
  assert.match(computerUse, /navigateMiraRoute\(step\.route, step\.hash\)/);
  assert.match(personalAppsPanel, /nextApps\.some\(\(app\) => app\.appId === initialOpenAppId\)/);
  assert.match(personalAppsPanel, /setOpenAppId\(/);
  assert.match(personalAppsPanel, /<DialogContent className=.*100dvh/);
  assert.match(personalAppsPanel, /<MarketplaceAppSurface/);
  assert.match(personalAppsPanel, /<MarketplaceManifestView[\s\S]*?immersive[\s\S]*?canRunActions/);
  assert.match(personalAppsPanel, /localStorageScope=/);
  assert.doesNotMatch(personalAppsPanel, /Deine persönliche Alo-App|Funktionsumfang/);
  const surface = read("components/marketplace/MarketplaceAppSurface.tsx");
  assert.match(surface, /<MarketplaceIcon icon=\{manifest.icon\}/);
  assert.match(surface, /\{title\}/);
  assert.match(surface, /\{children\}/);
});

test("Mira app drafts use independent IDs for open, install, rename and discard within one chat", () => {
  const draftsPanel = read("components/mira/MiraMarketplaceDraftsPanel.tsx");
  assert.match(miraPage, /const submissionDraftId =/);
  assert.match(miraPage, /draftId: submissionDraftId/);
  assert.match(miraPage, /miraMarketplaceDraftRecordId\(submissionDraftId\)/);
  assert.match(miraPage, /installMiraPersonalApp\(userId, draft\.draftId/);
  assert.match(miraPage, /openMiraApp=\$\{encodeURIComponent\(draft\.draftId\)\}/);
  assert.match(miraPage, /removeMiraMarketplaceDraft\(userId, activeMarketplaceDraft\.draftId\)/);
  assert.match(miraPage, /miraMarketplaceDraftRecordId\(activeMarketplaceDraft\.draftId\)/);
  assert.match(miraPage, /switchSession\(sessionId, draftId\)/);
  assert.match(draftsPanel, /key=\{draft\.draftId\}/);
  assert.match(draftsPanel, /onOpenDraft\(draft\.draftId, draft\.sessionId\)/);
  assert.match(draftsPanel, /removeMiraMarketplaceDraft\(userId, draftId\)/);
});

test("curated Marketplace catalog uses a Play-Store-style search, rows and full-screen detail page", () => {
  assert.match(marketplaceRoute, /<MarketplaceAppCatalog/);
  assert.match(appCatalog, /Apps und Spiele suchen/);
  assert.match(appCatalog, /MARKETPLACE_ICON_COMPONENTS\[plugin\.icon\]/);
  assert.match(appCatalog, /onClick=\{\(\) => showDetails\(plugin\.id\)\}/);
  assert.match(appCatalog, /!h-\[100dvh\] !w-screen !max-w-none/);
  assert.match(appCatalog, /describeMarketplacePermissions\(selected\)/);
  assert.match(appCatalog, /Installieren/);
  assert.match(appCatalog, /onToggle\(selected\.id, selected\.name, enabled\)/);
  assert.match(appCatalog, /openInstalled\(selected\.id\)/);
});

test("published admin apps keep their icon grid and launch through the reviewed app viewer", () => {
  assert.match(customApps, /MarketplaceIcon\s+icon=\{app\.manifest\.icon\}/);
  assert.match(customApps, /grid-cols-3[\s\S]*lg:grid-cols-6/);
  assert.match(customApps, /setSelectedAppId\(app\.appId\)/);
  assert.match(customApps, /!h-\[100dvh\] !w-screen !max-w-none/);
  assert.match(customApps, /Herunterladen & installieren/);
  assert.match(customApps, /AuthoredPermissionList manifest=\{selectedApp\.manifest\}/);
  assert.match(customApps, /<MarketplacePublishedAppViewer/);
  assert.match(customApps, /onInstallStateChange=\{persistInstallState\}/);
  assert.match(appViewer, /<MarketplaceManifestView/);
});

test("a failed shared Marketplace catalog can be retried without changing app data", () => {
  assert.match(customApps, /catalogState === "error"/);
  assert.match(customApps, /Erneut laden/);
  assert.match(customApps, /setCatalogRetryCount\(\(current\) => current \+ 1\)/);
  assert.ok(customApps.includes("}, [catalogRetryCount, isAdmin, listApps, userId]);"));
});

test("the icon registry covers all approved Marketplace icon IDs", () => {
  const iconList = read("lib/marketplace-authoring.ts");
  const ids = iconList.match(
    /export const MARKETPLACE_ICON_IDS[\s\S]*?Object\.freeze\(\[([\s\S]*?)\]\)/,
  )?.[1];
  assert.ok(ids);
  for (const id of ids.matchAll(/"([a-z]+)"/g)) {
    assert.match(iconRegistry, new RegExp(`\\b${id[1]}\\s*:`));
  }
});
