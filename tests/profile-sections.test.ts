import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PROFILE_SETTINGS_CATEGORIES, PROFILE_SETTINGS_GROUPS } from "../src/lib/profile-settings";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const profile = read("routes/_authenticated/profile-page-impl.tsx");
const hero = read("components/profile/ProfileHero.tsx");
const settingsRoute = read("routes/_authenticated/settings.$category.tsx");
const categoryRow = read("components/settings/SettingsCategoryRow.tsx");
const profileRoute = read("routes/_authenticated/profile.tsx");

const expectedCategories = [
  "profile",
  "apps",
  "appearance",
  "training",
  "community",
  "notifications",
  "controls",
  "privacy",
  "history",
  "support",
  "security",
  "alo-lokal",
];

test("settings hub has twelve genuine, grouped categories with allowlisted destinations", () => {
  assert.deepEqual(
    PROFILE_SETTINGS_CATEGORIES.map(({ id }) => id),
    expectedCategories,
  );
  assert.equal(PROFILE_SETTINGS_GROUPS.flatMap((group) => group.categories).length, 12);
  assert.match(profile, /aria-label="Einstellungsbereiche"/);
  assert.match(profile, /SettingsCategoryGroups/);
  assert.match(profile, /<SettingsCategoryRow\s+key=\{categoryId\}\s+categoryId=\{categoryId\}/);
  assert.match(categoryRow, /to="\/settings\/\$category"/);
  assert.match(settingsRoute, /beforeLoad:[\s\S]*?isProfileSettingsCategory\(params\.category\)/);
  assert.match(settingsRoute, /return <ProfilePage sectionId=\{category\} \/>/);
});

test("choosing a settings category opens a dedicated page instead of expanding an accordion", () => {
  assert.match(profile, /<SettingsCategoryScreen>/);
  assert.doesNotMatch(profile, /<SettingsSection\b/);
  assert.doesNotMatch(categoryRow, /aria-expanded|onClick=\{\(\)\s*=>/);
  assert.match(profile, /to="\/profile"[\s\S]*?aria-label="Zurück zu Einstellungen"/);
  assert.match(profile, /data-settings-category-screen="true"/);
  const categoryScreen = profile.slice(
    profile.indexOf("function SettingsCategoryScreen"),
    profile.indexOf("function SettingsBlock"),
  );
  assert.doesNotMatch(categoryScreen, /<h2\b/);
  const categoryBlocks = profile.slice(
    profile.indexOf("function SettingsBlock"),
    profile.indexOf("type SettingsCategoryContentProps"),
  );
  assert.match(categoryBlocks, /<h2 className="text-sm font-bold">\{title\}<\/h2>/);
});

test("keeps the existing profile summary and real settings features available", () => {
  assert.equal((profile.match(/<ProfileSummaryCard/g) ?? []).length, 2);
  assert.equal(
    (
      profile.match(
        /<SettingsCategoryGroups\s+query=\{settingsSearch\}\s+onQueryChange=\{setSettingsSearch\}\s+facts=\{facts\}\s+\/>/g,
      ) ?? []
    ).length,
    2,
  );
  for (const component of [
    "<AppsSettingsList />",
    "<MenuAccentPicker />",
    "<DesignStylePicker />",
    "<NavigationLayoutPicker />",
    "<CoachPanel",
    "<FriendsPanel userId={profile.id} />",
    "<BadgeGallery />",
    "<NotificationSettings />",
    "<PublicProfileSettings />",
    "<AloWebAppGuide />",
    "<ErrorReportsPanel />",
  ]) {
    assert.ok(profile.includes(component), `existing settings feature is missing: ${component}`);
  }
  assert.match(
    profile,
    /<ThemePicker\s+profileId=\{profile\?\.id\}\s+initialTheme=\{profile\?\.theme \?\? null\}\s+isAnonymous=\{props\.isAnonymous\}\s+\/>/,
  );
  assert.match(profile, /aria-label="Athletenprofil"/);
  assert.match(profile, /<ProfileHero/);
  assert.match(hero, /role="progressbar"\s+aria-label="Fortschritt zum nächsten Level"/);
  assert.match(profile, /best_count: profile\.best_count \?\? 0/);
  assert.match(profile, /longest_streak: profile\.longest_streak \?\? 0/);
  assert.match(profileRoute, /return <ProfilePage \/>/);
  assert.doesNotMatch(profileRoute, /AloPageSidebar/);
});

test("mobile category cards and settings controls retain large touch targets and readable inputs", () => {
  assert.match(categoryRow, /min-h-16/);
  assert.match(profile, /min-h-11 w-full/);
  assert.match(profile, /text-base outline-none/);
  assert.match(profile, /<Switch\s+id=\{switchId\}\s+aria-label=\{label\}\s+checked=\{on\}/);
  assert.match(read("components/ui/switch.tsx"), /size-\[44px\]/);
  assert.match(profile, /<AppPageHeader\s+title=\{title\}\s+titleRef=/);
});

test("feedback settings use one labelled controlled switch and the original handlers", () => {
  const row = profile.slice(profile.indexOf("function ToggleRow("));
  assert.match(row, /const switchId = useId\(\)/);
  assert.match(row, /<label\s+htmlFor=\{switchId\}/);
  assert.match(
    row,
    /aria-label=\{label\}\s+checked=\{on\}(?:\s+aria-describedby=\{description \? descriptionId : undefined\})?\s+onCheckedChange=\{onToggle\}/,
  );
  assert.equal((row.match(/<Switch\b/g) ?? []).length, 1);
  assert.doesNotMatch(row, /onClick=|role="switch"/);
  assert.match(profile, /onToggle=\{props\.onToggleSound\}/);
  assert.match(profile, /onToggle=\{props\.onToggleHaptics\}/);
  assert.match(profile, /onToggle=\{props\.onToggleShare\}/);
});

test("feedback settings keep monochrome icons and keyboard focus without extra dividers", () => {
  const css = read("studio-settings.css");
  assert.match(css, /\[data-feedback-switch\] svg\s*\{[^}]*color: currentColor/);
  assert.match(
    css,
    /\[data-feedback-switch\] \[role="switch"\]:focus-visible\s*\{[^}]*outline-color: light-dark\(#000, #fff\)/,
  );
  assert.doesNotMatch(css, /\[data-feedback-switch\] \+ \[data-feedback-switch\]/);
});

test("homebar visibility uses the shared switch without changing preference actions", () => {
  const picker = read("components/NavigationLayoutPicker.tsx");
  assert.match(picker, /<Switch\s+data-alo-appearance-switch=""\s+checked=\{visible\}/);
  assert.match(picker, /aria-label="Erweiterte Navigation einblenden"/);
  assert.match(picker, /onCheckedChange=\{\(next\) => \{\s+applyNavigationVisibility\(next\)/);
  assert.match(picker, /setVisible\(next\)/);
  assert.match(picker, /new Event\("np-appearance-change"\)/);
  assert.match(picker, /applyNavigationLayout\(layout.id\)/);
  assert.match(read("studio-settings.css"), /\[data-alo-appearance-switch\]:focus-visible,/);
});
