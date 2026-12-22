import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/mira/SuperAiPage.tsx", "utf8");
const preview = readFileSync("src/components/marketplace/MiraMarketplaceDraftPreview.tsx", "utf8");

test("the selected app draft is previewed in both Mira designs", () => {
  const classic = page.indexOf('<DesignView variant="classic">');
  const sport = page.indexOf('<DesignView variant="sport">');
  assert.ok(classic >= 0 && sport > classic);
  assert.match(page.slice(classic, sport), /\{renderMarketplaceDraft\(\)\}/);
  assert.match(page.slice(sport), /\{renderMarketplaceDraft\(\)\}/);
  assert.match(page, /key=\{activeMarketplaceDraft\.draftId\}/);
  assert.match(preview, /aria-label="Interaktive Vorschau im Chat"/);
  assert.match(
    preview,
    /<MarketplaceManifestView key=\{JSON\.stringify\(manifest\)\} manifest=\{manifest\} preview \/>/,
  );
});

test("preview does not install or persist user entries automatically", () => {
  assert.doesNotMatch(preview, /<MarketplaceManifestView[^>]*localStorageScope=/);
  assert.match(preview, /onClick=\{onAskInstall\}/);
  assert.match(preview, /onClick=\{onConfirmInstall\}/);
});
