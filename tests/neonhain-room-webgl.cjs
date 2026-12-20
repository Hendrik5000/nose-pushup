const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");

async function main() {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const html = fs.readFileSync(
    path.join(__dirname, "../private-game-preview/neonhain-city-drive.html"),
    "utf8",
  );
  try {
    const pages = [];
    const errors = [];
    for (const [width, height] of [
      [844, 390],
      [1120, 680],
    ]) {
      const p = await b.newPage({ viewport: { width, height } });
      pages.push(p);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        let q = [],
          now = 0;
        window.requestAnimationFrame = (f) => (q.push(f), q.length);
        window.stepGame = (n) => {
          for (let i = 0; i < n; i++) {
            const a = q;
            q = [];
            now += 16.6667;
            a.forEach((f) => f(now));
          }
        };
        if (window.parent === window) {
          window.lastPose = null;
          window.addEventListener("message", (e) => {
            if (
              e.source === document.getElementById("game")?.contentWindow &&
              e.origin === "null" &&
              e.data?.type === "neonhain:pose:v1"
            )
              window.lastPose = e.data.pose;
          });
        }
      });
      const parent = `<!doctype html><body style="margin:0;background:#000"><iframe id="game" sandbox="allow-scripts" style="border:0;width:100vw;height:100dvh" srcdoc="${html.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"></iframe>`;
      await p.route("https://test.alo.local/room", (route) =>
        route.fulfill({ contentType: "text/html; charset=utf-8", body: parent }),
      );
      await p.goto("https://test.alo.local/room");
      const game = p.frameLocator("#game");
      await game.locator("#start-button").click({ timeout: 12000 });
      await p
        .frames()
        .at(-1)
        .evaluate(() => stepGame(2));
      assert.equal(await p.evaluate(() => lastPose), null);
    }
    const send = (page, active, snapshot) =>
      page.evaluate(
        ({ active, snapshot }) => {
          document
            .getElementById("game")
            .contentWindow.postMessage({ type: "neonhain:peers:v1", active, snapshot }, "*");
        },
        { active, snapshot },
      );
    await Promise.all(pages.map((page) => send(page, true, { peers: [], version: 1 })));
    for (const [i, p] of pages.entries()) {
      const f = p.frames().at(-1);
      await f.waitForFunction(() => roomActive);
      await f.evaluate((i) => {
        Object.assign(state, {
          x: roadCenters[4] + i * 5,
          z: roadCenters[4] + i * 10,
          heading: 0,
          speed: 0,
          vx: 0,
          vz: 0,
        });
        stepGame(18);
      }, i);
      await p.waitForFunction(() => lastPose?.mode === "car");
    }
    const poses = await Promise.all(pages.map((p) => p.evaluate(() => lastPose)));
    for (const [i, p] of pages.entries()) {
      const other = poses[1 - i];
      const f = p.frames().at(-1);
      await send(p, true, { peers: [{ ...other, slot: 2 }], version: 2 });
      await f.waitForFunction(() => roomPeers.size === 1);
      const state = await f.evaluate(() => {
        let drawn = 0;
        const draw = drawMesh;
        const peer = roomPeers.get(2);
        drawMesh = (mesh, model) => {
          if (Math.abs(model[12] - peer.x) < 0.001 && Math.abs(model[14] - peer.z) < 0.001) drawn++;
          return draw(mesh, model);
        };
        try {
          stepGame(10);
        } finally {
          drawMesh = draw;
        }
        return { x: peer.x, z: peer.z, error: gl.getError(), drawn };
      });
      assert.ok(state.drawn > 0);
      assert.deepEqual(
        { x: state.x, z: state.z, error: state.error },
        { x: other.x, z: other.z, error: 0 },
      );
      if (i === 1 && process.env.SAVE_ROOM_SCREENSHOT === "1") {
        const cdp = await p.context().newCDPSession(p);
        const capture = await cdp.send("Page.captureScreenshot", {
          format: "jpeg",
          quality: 85,
          fromSurface: true,
        });
        fs.writeFileSync(
          path.join(__dirname, "../Neonhain-Zwei-Spieler-Lokal.jpg"),
          Buffer.from(capture.data, "base64"),
        );
      }
      await send(p, false, { peers: [], version: 0 });
      await f.waitForFunction(() => !roomActive && roomPeers.size === 0);
    }
    assert.deepEqual(errors, []);
    console.log(
      "2 sandboxed Chromium/WebGL views: solo sends nothing, active rooms exchange poses, remote mesh renders, disconnect clears.",
    );
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
