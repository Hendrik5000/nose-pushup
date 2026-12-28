import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const profile = read("routes/_authenticated/profile-page-impl.tsx");
const apps = read("components/settings/AppSettingsPage.tsx");
const styles = read("components/settings/alo-settings-surface.css");

test("profile overview and detail use one full-width surface and no duplicate category menus", () => {
  assert.doesNotMatch(profile, /SettingsActionsSidebar|AloPageSidebarTrigger|max-w-5xl/);
  assert.equal((profile.match(/settings-detail flex/g) ?? []).length, 2);
  assert.match(profile, /aria-label="Zurück zu Einstellungen"/);
  assert.match(profile, /<AppPageHeader\s+title=\{title\}/);
  assert.match(profile, /data-settings-category-list="true"/);
  assert.match(styles, /width: 100%;\s*max-width: none;/);
});

test("app settings share the same full-width surface without overriding light or contrast mode", () => {
  assert.match(profile, /import "@\/components\/settings\/alo-settings-surface.css"/);
  assert.match(apps, /import "\.\/alo-settings-surface.css"/);
  assert.doesNotMatch(apps, /max-w-3xl/);
  assert.match(styles, /:not\(\[data-theme="contrast"\]\)/);
  assert.match(styles, /background: light-dark\(#fff, #000\)/);
  assert.match(styles, /env\(safe-area-inset-left, 0px\)/);
  assert.match(styles, /env\(safe-area-inset-right, 0px\)/);
});
