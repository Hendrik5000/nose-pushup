import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");

test("guest inbox keeps navigation anchors without showing account-only forms", () => {
  assert.match(
    page,
    /if \(postfach\.isGuest\)\s*\{[\s\S]*?<PostfachGuestOverview \/>[\s\S]*?return \([\s\S]*?<FriendCodeCard \/>/,
  );
  for (const id of ["postfach-open", "postfach-history", "postfach-add"]) {
    assert.match(page, new RegExp(`id: "${id}"`));
  }
  assert.match(page, /category: "profile"[\s\S]*?Zum Konto/);
});

test("the inbox only lifts the global minimum width on the guest view", () => {
  const css = readFileSync("src/studio-utilities.css", "utf8");
  assert.match(
    css,
    /html:root:has\(main\.alo-postfach-page \[data-postfach-guest\]\),\s*html:root:has\(main\.alo-postfach-page \[data-postfach-guest\]\) body\s*\{\s*min-width: 0;/,
  );
});
