import { readFile } from "node:fs/promises";
import { preparePrivateGameMenuDocument } from "../../src/lib/private-game-menu-bridge";
import { expect, test } from "./fixtures";

test("Neonhain exports the automatic save without modifying its protected copy", async ({
  member: page,
}) => {
  const key = "alo:neonhain:auto:v1:00000000-0000-4000-8000-000000000001";
  const game = {
    version: 1,
    score: 123,
    checkpoints: 2,
    balance: 500,
    active: {
      model: "kaito",
      color: "#125555",
      original: "#125555",
      fuel: 80,
      damage: 5,
      visual: { paint: "stock", rim: "stock", seat: "stock", body: "stock" },
    },
    activeBay: -1,
    garage: [null, null, null],
    tuning: [],
    receipts: [],
  };
  const saved = JSON.stringify({ savedAt: "2026-12-31T12:00:00Z", game });
  await page.addInitScript(
    ({ key, saved }) => {
      if (window === window.top) localStorage.setItem(key, saved);
    },
    { key, saved },
  );
  const document = preparePrivateGameMenuDocument(
    "neonhain-city-drive",
    `<html><body>
      <div id="overlay" data-mode="intro"><div class="overlay-card">
        <div class="overlay-actions"><button id="start">Spiel starten</button></div>
      </div></div>
      <script>
        window.addEventListener("message", (event) => {
          if (event.source !== parent) return;
          const cmd = event.data;
          if (cmd?.type === "alo:neonhain:save-command:v1" && cmd.action === "restore")
            parent.postMessage({type:"alo:neonhain:save-reply:v1",action:"restore",token:cmd.token,ok:true},"*");
        });
        parent.postMessage({type:"alo:neonhain:screen:v1",screen:"intro"},"*");
      </script>
    </body></html>`,
  );
  await page.route("**/_serverFn/**", (route) =>
    (route.request().postData() ?? "").includes("neonhain-city-drive")
      ? route.fulfill({ json: { result: document, context: {} } })
      : route.fallback(),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/games?game=neonhain-city-drive");
  const frame = page.locator("iframe");
  await expect(frame.contentFrame().locator("#overlay")).not.toHaveAttribute("inert");
  await page.getByRole("button", { name: "Neonhain-Menü" }).click();
  await page.getByText("Spielstände", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Automatischen Stand als Datei sichern" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("neonhain-autosave.json");
  expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual(game);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(saved);
});
