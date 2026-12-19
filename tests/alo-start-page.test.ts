import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getAloStartRedirect } from "../src/lib/alo-start-page";

test("the Alo root redirects to Mira, while exact app links remain intact", () => {
  for (const path of ["/", "/?view=dashboard", "/?view=gta6"]) {
    assert.equal(getAloStartRedirect(new URL(path, "https://alo.test").pathname), "/ai");
  }
  for (const path of ["/ai", "/chat", "/gta6", "/training", "/clubs", "/areas"]) {
    assert.equal(getAloStartRedirect(path), null);
  }
});

test("old chooser and Dashboard catalog item are not reachable from the new shell", () => {
  const layout = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const settings = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");
  assert.match(layout, /getAloStartRedirect\(location.pathname\)/);
  assert.match(layout, /redirect\(\{ href: entry, replace: true \}\)/);
  assert.doesNotMatch(layout, /browserGta6Storage|getAloStartPage/);
  assert.doesNotMatch(shell, /id: "dashboard"/);
  assert.doesNotMatch(settings, /StartPagePicker/);
  assert.match(
    shell,
    /data-alo-app-dock=\{[\s\S]*?pathname === "\/gta6"[\s\S]*?pathname === "\/clubs"[\s\S]*?pathname === "\/alarm"/,
  );
});
