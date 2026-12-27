import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getAloStartRedirect } from "../src/lib/alo-start-page";
import { ALO_DOCK_DEFAULTS } from "../src/lib/alo-dock";
import { activeAloDockPin } from "../src/lib/alo-dock-active";
import { aloAppSection } from "../src/lib/alo-app-sections";

test("the Alo root redirects to Mira, while exact app links remain intact", () => {
  for (const path of ["/", "/?view=dashboard", "/?view=gta6"]) {
    assert.equal(getAloStartRedirect(new URL(path, "https://alo.test").pathname), "/ai");
  }
  for (const path of ["/ai", "/chat", "/gta6", "/training", "/clubs", "/areas", "/dashboard"]) {
    assert.equal(getAloStartRedirect(path), null);
  }
});

test("the old start chooser stays gone and the start page never becomes the Dashboard", () => {
  const layout = readFileSync("src/routes/_authenticated/route.tsx", "utf8");
  const shell = readFileSync("src/components/alo/AloMobileShell.tsx", "utf8");
  const settings = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");
  assert.match(layout, /getAloStartRedirect\(location.pathname\)/);
  assert.match(layout, /redirect\(\{ href: entry, replace: true \}\)/);
  assert.doesNotMatch(layout, /browserGta6Storage|getAloStartPage/);
  assert.doesNotMatch(settings, /StartPagePicker/);
  assert.match(
    shell,
    /data-alo-app-dock=\{[\s\S]*?pathname === "\/gta6"[\s\S]*?pathname === "\/clubs"[\s\S]*?pathname === "\/alarm"/,
  );
});

test("the Dashboard is an opt-in dock app and never a default pin", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const shell = read("src/components/alo/AloMobileShell.tsx");
  assert.match(shell, /id: "dashboard",\s+label: "Dashboard",\s+href: "\/dashboard"/);
  assert.equal((ALO_DOCK_DEFAULTS as readonly string[]).includes("dashboard"), false);
  assert.equal(aloAppSection("dashboard").id, "tools");
  assert.equal(
    activeAloDockPin("/dashboard", [{ id: "dashboard", href: "/dashboard" }], ["dashboard"], []),
    "dashboard",
  );
  assert.match(
    read("src/routes/_authenticated/route.tsx"),
    /useAloDock =[\s\S]*?pathname === "\/dashboard"/,
  );
  // Outside "/" the index match is absent, so the view must read the layout context.
  assert.doesNotMatch(
    read("src/routes/_authenticated/index.tsx"),
    /[^a-zA-Z]Route\.useRouteContext/,
  );
  assert.match(
    read("src/alo-mobile-shell.css"),
    /\[data-alo-dashboard\]\s+main\.alo-oneui9-fullscreen-home \{[^}]*--alo-shell-dock-height/,
  );
});
