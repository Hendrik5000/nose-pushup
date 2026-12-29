// Run against a local build with synthetic configuration. No live backend traffic.
import { chromium } from "@playwright/test";
const port = Number(process.argv[2] || 5100);
const origin = new URL("http://127.0.0.1:" + port).origin;
const times = [];
for (let run = 1; run <= 5; run++) {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const session = await page.context().newCDPSession(page);
    await session.send("Network.enable");
    await session.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: 200000,
      uploadThroughput: 100000,
    });
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(origin, { waitUntil: "commit", timeout: 60000 });
    await page
      .locator("input[type=email]:visible,input[type=password]:visible")
      .or(page.getByText(/^(Anmelden|Einloggen|Mit Google.*)$/).filter({ visible: true }))
      .first()
      .waitFor({ state: "visible", timeout: 60000 });
    const ms = await page.evaluate(() => Math.round(performance.now()));
    times.push(ms);
    console.log({ run, ms });
  } finally {
    await browser.close();
  }
}
console.log({ medianMs: times.sort((a, b) => a - b)[2] });
