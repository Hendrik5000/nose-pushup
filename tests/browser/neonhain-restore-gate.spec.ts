import { preparePrivateGameMenuDocument } from "../../src/lib/private-game-menu-bridge";
import { expect, test } from "./fixtures";

test("Neonhain protects the start menu until the saved game is restored", async ({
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
  // This fixture implements the real sandbox protocol but controls the acknowledgement.
  const document = preparePrivateGameMenuDocument(
    "neonhain-city-drive",
    `<html><body>
      <div id="overlay" data-mode="intro"><div class="overlay-card">
        <div class="overlay-actions"><button id="start">Spiel starten</button></div>
      </div></div><p id="score">0</p>
      <script>
        let pending;
        window.addEventListener("message", (event) => {
          if (event.source !== parent) return;
          const cmd = event.data;
          if (cmd?.type === "alo:neonhain:save-command:v1" && cmd.action === "restore") {
            pending = cmd;
            document.body.dataset.restoreReceived = "true";
          }
          if (cmd?.type === "fixture-ack" && pending) {
            document.querySelector("#score").textContent = String(pending.game.score);
            parent.postMessage({type:"alo:neonhain:save-reply:v1",action:"restore",token:pending.token,ok:true},"*");
            pending = null;
          }
        });
        document.querySelector("#start").addEventListener("click", () => {
          document.body.dataset.started = "true";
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
  const inner = frame.contentFrame();
  await expect(inner.locator("body")).toHaveAttribute("data-restore-received", "true");
  await expect(inner.locator("#overlay")).toHaveAttribute("inert", "");
  await expect(frame).toHaveAttribute("inert", "");
  await expect(
    page.getByRole("status").filter({ hasText: "Spielstand wird geladen" }),
  ).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(saved);
  await frame.evaluate((el: HTMLIFrameElement) =>
    el.contentWindow?.postMessage({ type: "fixture-ack" }, "*"),
  );
  await expect(frame).not.toHaveAttribute("inert");
  await expect(inner.locator("#overlay")).not.toHaveAttribute("inert");
  await expect(inner.locator("#score")).toHaveText("123");
  await inner.getByRole("button", { name: "Spiel starten" }).click();
  await expect(inner.locator("body")).toHaveAttribute("data-started", "true");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(saved);
});
