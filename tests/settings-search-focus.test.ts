import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const styles = readFileSync("src/studio-settings.css", "utf8");
const typing = readFileSync("src/alo-typing.css", "utf8");

test("every field with an icon or a button draws one visible, theme-aware focus ring", () => {
  // The ring belongs to the shared pill; neither the input nor a page adds a second one.
  assert.match(
    typing,
    /outline: 2px solid transparent;[^}]*&:focus-within \{\s*outline-color: var\(--ring\)/,
  );
  assert.match(typing, /& :is\(input, textarea\) \{[^}]*outline: none/);
  assert.doesNotMatch(styles, /settings-search-(?:field|input)[^{]*:focus/);
  for (const page of [
    "src/routes/_authenticated/profile-page-impl.tsx",
    "src/routes/_authenticated/tools.tsx",
    "src/routes/_authenticated/coach.tsx",
    "src/components/alo/AloMobileShell.tsx",
    "src/components/alo/GlobalSearch.tsx",
    "src/components/marketplace/MarketplaceAppCatalog.tsx",
    "src/components/postfach/PostfachPage.tsx",
  ])
    assert.match(readFileSync(page, "utf8"), /data-alo-field/, page);
});

test("narrow settings preserve room for a readable title and retain a home action", () => {
  assert.match(styles, /grid-template-columns: 2\.75rem minmax\(0, 1fr\) 2\.75rem;/);
  assert.match(styles, /\.settings-header-profile-shortcut\s*\{\s*display: none;/);
  assert.match(styles, /html:root:has\(main\.alo-profile-page\) body\s*\{\s*min-width: 0;/);
});
