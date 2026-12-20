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
  let db;
  try {
    let rpc;
    let room;
    if (process.env.PGLITE_PATH) {
      const { PGlite } = require(process.env.PGLITE_PATH);
      db = new PGlite();
      const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
      await db.exec(`
        create role anon nologin; create role authenticated nologin;
        create schema auth; grant usage on schema auth to anon,authenticated;
        create table auth.users(id uuid primary key);
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        create function auth.jwt() returns jsonb language sql stable as $$
          select current_setting('request.jwt.claims',true)::jsonb $$;
      `);
      await db.exec(fs.readFileSync(path.join(__dirname, "../staging/neonhain-room.sql"), "utf8"));
      for (let i = 1; i <= 3; i++) await db.query("insert into auth.users values($1)", [id(i)]);
      rpc = (who, op) =>
        db.transaction(async (tx) => {
          await tx.exec("set local role authenticated;");
          await tx.query(
            "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
            [id(who), JSON.stringify({ is_anonymous: false })],
          );
          return (
            await tx.query("select public.neonhain_room($1::jsonb) as result", [JSON.stringify(op)])
          ).rows[0].result;
        });
      const created = await rpc(1, { action: "create" });
      room = created.id;
      assert.deepEqual(await rpc(2, { action: "join", code: created.code }), { id: room, slot: 2 });
      assert.equal(await rpc(3, { action: "sync", room }), null);
    }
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
    if (rpc) {
      for (const [i, pose] of poses.entries()) {
        assert.ok(await rpc(i + 1, { action: "sync", room, pose }));
      }
    }
    for (const [i, p] of pages.entries()) {
      const other = poses[1 - i];
      const f = p.frames().at(-1);
      const snapshot = rpc
        ? await rpc(i + 1, { action: "sync", room })
        : { peers: [{ ...other, slot: 2 }], version: 2 };
      assert.equal(snapshot.peers.length, 1);
      const slot = snapshot.peers[0].slot;
      await send(p, true, snapshot);
      await f.waitForFunction(() => roomPeers.size === 1);
      const state = await f.evaluate((slot) => {
        let drawn = 0;
        const draw = drawMesh;
        const peer = roomPeers.get(slot);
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
      }, slot);
      assert.ok(state.drawn > 0);
      assert.deepEqual(
        { x: state.x, z: state.z, error: state.error },
        { x: other.x, z: other.z, error: 0 },
      );
      if (i === 0 && process.env.SAVE_ROOM_SCREENSHOT === "1") {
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
    if (rpc) {
      assert.equal(await rpc(1, { action: "leave", room }), true);
      assert.equal(await rpc(2, { action: "sync", room }), null);
      console.log(
        "Both Chromium windows exchanged their actual frame poses through disposable PostgreSQL room RPC.",
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "2 sandboxed Chromium/WebGL views: solo sends nothing, active rooms exchange poses, remote mesh renders, disconnect clears.",
    );
  } finally {
    if (db) await db.close();
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
