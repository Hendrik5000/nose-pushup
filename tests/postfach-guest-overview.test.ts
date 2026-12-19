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
