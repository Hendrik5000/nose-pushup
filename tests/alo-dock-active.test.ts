import assert from "node:assert/strict";
import { test } from "node:test";
import { activeAloDockPin } from "../src/lib/alo-dock-active";

const allowed = [
  { id: "mira", href: "/ai" },
  { id: "games", href: "/games" },
  { id: "gta6", href: "/gta6" },
  { id: "sport", href: "/sports" },
  { id: "settings", href: "/profile" },
  { id: "leitstelle", href: "https://alo-leitstelle.steadymast129.chatgpt.site" },
];

test("one visible tab is current, preferring the exact app to a folder or parent", () => {
  const folders = [{ id: "folder:games", apps: ["gta6"] }];
  assert.equal(
    activeAloDockPin("/gta6", allowed, ["games", "folder:games", "gta6"], folders),
    "gta6",
  );
  assert.equal(
    activeAloDockPin("/gta6", allowed, ["games", "folder:games"], folders),
    "folder:games",
  );
  assert.equal(activeAloDockPin("/gta6", allowed, ["games"], folders), "games");
  assert.equal(activeAloDockPin("/gta66", allowed, ["games"], folders), null);
  assert.equal(activeAloDockPin("/match/123", allowed, ["sport"], folders), "sport");
  assert.equal(
    activeAloDockPin("/settings/appearance", allowed, ["settings"], folders),
    "settings",
  );
});

test("the library has its own current link; absent pins and external links are never current", () => {
  assert.equal(activeAloDockPin("/areas", allowed, ["mira"], []), null);
  assert.equal(activeAloDockPin("/ai", allowed, ["games"], []), null);
  assert.equal(activeAloDockPin("/ai/", allowed, ["mira"], []), "mira");
  assert.equal(
    activeAloDockPin(
      "https://alo-leitstelle.steadymast129.chatgpt.site",
      allowed,
      ["leitstelle"],
      [],
    ),
    null,
  );
});
