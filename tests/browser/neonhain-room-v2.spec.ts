import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import { test, expect, type Page, type Frame } from "@playwright/test";
import { neonhainRoomSchema } from "../../src/lib/neonhain-room-api";

test.use({
  launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type Pose = { x: number; z: number; heading: number; mode: "car" | "foot"; sequence: number };

test("two isolated Neonhain WebGL contexts draw actual peer poses over the pilot SQL", async ({
  browser,
}) => {
  test.setTimeout(360_000);
  const db = new PGlite();
  const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
  const pageErrors: string[] = [];
  let keepAlive: ReturnType<typeof setInterval> | undefined;
  let heartbeat: Promise<void> | undefined;
  let heartbeatError: unknown;
  const stopHeartbeat = async () => {
    if (keepAlive !== undefined) clearInterval(keepAlive);
    keepAlive = undefined;
    await heartbeat;
    if (heartbeatError) throw heartbeatError;
  };
  try {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin;
      create schema auth; grant usage on schema auth to anon,authenticated;
      create table auth.users(id uuid primary key);
      create table public.user_blocks(blocker_id uuid, blocked_id uuid, primary key(blocker_id,blocked_id));
      create function public.alo_blocked(a uuid,b uuid) returns boolean language sql stable security definer
        set search_path=pg_catalog,public as $blocked$
          select exists(select 1 from public.user_blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)) $blocked$;
      revoke all on function public.alo_blocked(uuid,uuid) from public,anon,authenticated,service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select current_setting('app.jwt',true)::jsonb $$;
    `);
    await db.exec(
      await readFile(
        new URL("../../staging/neonhain-room-v2-production-pilot.sql", import.meta.url),
        "utf8",
      ),
    );
    for (let n = 1; n <= 3; n++) await db.query("insert into auth.users values($1)", [id(n)]);
    // Real per-client cadence and serialized transactions. Software WebGL steps
    // can take longer than the room lease, so keep both actual SQL sessions alive.
    // No DB clock, rate-gate or heartbeat rows are modified by this fixture.
    const nextSync = new Map<number, number>();
    let pending: Promise<unknown> = Promise.resolve();
    function rpc(n: number, body: Record<string, unknown>) {
      const result = pending.then(async () => {
        if (body.action === "sync") await wait(Math.max(0, (nextSync.get(n) ?? 0) - Date.now()));
        try {
          return await db.transaction(async (tx) => {
            await tx.exec("set local role authenticated;");
            await tx.query("select set_config('app.uid',$1,true),set_config('app.jwt',$2,true)", [
              id(n),
              JSON.stringify({ is_anonymous: false }),
            ]);
            return (
              await tx.query<{ result: unknown }>(
                "select public.neonhain_room_v2($1::jsonb) as result",
                [JSON.stringify({ expected_owner: id(n), ...body })],
              )
            ).rows[0].result;
          });
        } finally {
          if (body.action === "sync") nextSync.set(n, Date.now() + 500);
        }
      });
      pending = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    }
    const html = await readFile(
      new URL("../../private-game-preview/neonhain-city-drive.html", import.meta.url),
      "utf8",
    );
    const parent = `<!doctype html><body style="margin:0;background:#000"><iframe id="game" sandbox="allow-scripts" style="border:0;width:100vw;height:100dvh" srcdoc="${html.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"></iframe>`;
    const pages: Page[] = [],
      frames: Frame[] = [];
    for (const [width, height] of [
      [844, 390],
      [960, 540],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
        // The opaque sandbox itself already forbids service workers. Avoid
        // Playwright's injected blocker touching navigator.serviceWorker there.
        serviceWorkers: "allow",
      });
      // Only the explicit synthetic page route can be served; no external game
      // resources, network, service workers or user accounts are involved.
      await context.route("**/*", (route) => route.abort());
      contexts.push(context);
      const page = await context.newPage();
      pages.push(page);
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await context.addInitScript(() => {
        if (window.parent === window) {
          const root = window as unknown as { lastPose: Pose | null };
          root.lastPose = null;
          window.addEventListener("message", (e) => {
            if (
              e.source ===
                (document.getElementById("game") as HTMLIFrameElement | null)?.contentWindow &&
              e.origin === "null" &&
              e.data?.type === "neonhain:pose:v1"
            )
              root.lastPose = e.data.pose;
          });
          return;
        }
        let now = performance.now(),
          index = 0;
        const callbacks = new Map<number, FrameRequestCallback>();
        window.requestAnimationFrame = (fn) => {
          const ticket = ++index;
          callbacks.set(ticket, fn);
          return ticket;
        };
        window.cancelAnimationFrame = (ticket) => {
          callbacks.delete(ticket);
        };
        Object.assign(window, {
          stepGame(n: number, delta = 16.6667) {
            now = Math.max(now, performance.now());
            for (let i = 0; i < n; i++) {
              const ready = [...callbacks.values()];
              callbacks.clear();
              now += delta;
              ready.forEach((fn) => fn(now));
            }
          },
        });
      });
      await page.route("https://neonhain-room-test.invalid/room", (route) =>
        route.fulfill({ contentType: "text/html; charset=utf-8", body: parent }),
      );
      await page.goto("https://neonhain-room-test.invalid/room");
      const game = page.frameLocator("#game");
      // Existing real game; this must not silently skip when software WebGL is unavailable.
      await expect(game.locator("#start-button")).toBeEnabled({ timeout: 60_000 });
      const frame = page.frames().find((f) => f.parentFrame());
      assert.ok(frame);
      frames.push(frame);
      // A real, supported native graphics setting avoids costly full-resolution
      // software-GPU effects while still executing the actual WebGL renderer.
      await frame.evaluate('qualitySelect.value="0.6";applyQuality()');
      await game.locator("#start-button").click({ timeout: 60_000 });
      await frame.evaluate("stepGame(1)");
      console.info("Neonhain fixture: actual WebGL game started", pages.length);
      assert.equal(
        await page.evaluate(() => (window as unknown as { lastPose: Pose | null }).lastPose),
        null,
      );
    }
    console.info("Neonhain fixture: creating two isolated SQL memberships");
    assert.equal(await rpc(1, { action: "status" }), false);
    await db.query("insert into neonhain_room_private_v2.pilot_members values(1,$1),(2,$2)", [
      id(1),
      id(2),
    ]);
    // This is an in-memory PGlite instance with synthetic users only.
    await db.exec(
      "update neonhain_room_private_v2.pilot_config set enabled=true,activated_at=clock_timestamp(),enabled_until=clock_timestamp()+interval '14 minutes',sync_budget_left=4000",
    );
    assert.equal(await rpc(1, { action: "status" }), true);
    assert.equal(await rpc(2, { action: "status" }), true);
    assert.equal(await rpc(3, { action: "status" }), false);
    const a = neonhainRoomSchema.parse(await rpc(1, { action: "create" }));
    const b = neonhainRoomSchema.parse(await rpc(2, { action: "join", code: a.code }));
    const rooms = [a, b];
    assert.equal(a.id, b.id);
    assert.equal(await rpc(3, { action: "sync", room: a.id, lease: b.lease }), null);
    async function sync(i: number, pose?: Pose) {
      const room = rooms[i];
      const result = await rpc(i + 1, {
        action: "sync",
        room: room.id,
        lease: room.lease,
        ...(pose ? { pose } : {}),
      });
      if (!result || typeof result !== "object" || !("version" in result)) {
        const status = await db.query(
          "select count(*)::int as members, max(extract(epoch from clock_timestamp()-heartbeat))::float8 as oldest_seconds from neonhain_room_private_v2.members where room_id=$1",
          [room.id],
        );
        assert.fail(
          `Synthetic room sync failed for slot ${room.slot}: ${JSON.stringify({
            status: status.rows[0],
            result,
            hasPose: Boolean(pose),
          })}`,
        );
      }
      return result;
    }
    keepAlive = setInterval(() => {
      if (heartbeat || heartbeatError) return;
      heartbeat = (async () => {
        await sync(0);
        await sync(1);
      })()
        .catch((error) => {
          heartbeatError = error;
        })
        .finally(() => {
          heartbeat = undefined;
        });
    }, 1000);
    const channel = "00000000-0000-4000-8000-000000000999";
    const send = (page: Page, active: boolean, snapshot: unknown) =>
      page.evaluate(
        ({ active, snapshot, channel }) => {
          (document.getElementById("game") as HTMLIFrameElement).contentWindow!.postMessage(
            { type: "neonhain:peers:v1", channel, active, snapshot },
            "*",
          );
        },
        { active, snapshot, channel },
      );
    for (const [i, page] of pages.entries()) {
      await page.bringToFront();
      await send(page, true, await sync(i));
      await frames[i].evaluate(
        `Object.assign(state,{x:roadCenters[CENTRAL_ROAD]+${i * 8},z:roadCenters[CENTRAL_ROAD],heading:0,speed:0,vx:0,vz:0});stepGame(1,600)`,
      );
      await expect
        .poll(() =>
          page.evaluate(() => (window as unknown as { lastPose: Pose | null }).lastPose?.mode),
        )
        .toBe("car");
    }
    const current = (page: Page) =>
      page.evaluate(() => (window as unknown as { lastPose: Pose }).lastPose);
    const prior = await current(pages[0]);
    await pages[0].bringToFront();
    await send(pages[0], true, await sync(0));
    await frames[0].waitForFunction("roomVisual.isActive()", undefined, { polling: 100 });
    await frames[0].locator("#scene").focus();
    await pages[0].keyboard.down("ArrowUp");
    // Advance the actual native car physics under a real keyboard press,
    // rendering once to publish the resulting native state. Do not spend a
    // dozen full software-GPU world renders on physics-only intermediate ticks.
    await frames[0].evaluate("for(let i=0;i<12;i++)updateCar(.05);stepGame(1,600)");
    await pages[0].keyboard.up("ArrowUp");
    await expect
      .poll(async () => {
        const p = await current(pages[0]);
        return Math.hypot(p.x - prior.x, p.z - prior.z);
      })
      .toBeGreaterThan(0.1);
    console.info("Neonhain fixture: actual car movement received from first frame");
    for (const [i, page] of pages.entries()) {
      // The game is intentionally frame-stepped, not running freely between
      // assertions. Republish the latest actually emitted positions before
      // each draw proof, rather than inventing positions or prolonging DB TTLs.
      const poses = await Promise.all(pages.map(current));
      await sync(0, poses[0]);
      await sync(1, poses[1]);
      const other = poses[1 - i];
      await page.bringToFront();
      await send(page, true, await sync(i));
      const frame = frames[i];
      await frame.waitForFunction("roomVisual.peers.size===1", undefined, { polling: 100 });
      const observed = (await frame.evaluate(`(() => {
        const peer=roomVisual.peers.values().next().value, slot=peer.target.slot;
        const mesh=parkedPlayerMesh("kaito",roomSlotColors[slot-1]);
        const original=drawCar;let draws=0;
        drawCar=(m,matrix,distance)=>{
          if(m===mesh&&Math.hypot(matrix[12]-peer.x,matrix[14]-peer.z)<.01) draws++;
          return original(m,matrix,distance);
        };
        try{for(let i=0;i<3 && !(draws>0 && mesh.vertices);i++)stepGame(1);}finally{drawCar=original;}
        return {target:peer.target,draws,meshReady:!!mesh.vertices,error:gl.getError()};
      })()`)) as { target: Pose; draws: number; meshReady: boolean; error: number };
      assert.ok(Math.abs(observed.target.x - other.x) <= 0.000501);
      assert.ok(Math.abs(observed.target.z - other.z) <= 0.000501);
      assert.equal(observed.target.mode, "car");
      assert.ok(observed.draws > 0 && observed.meshReady);
      assert.equal(observed.error, 0);
      console.info("Neonhain fixture: actual WebGL peer vehicle drawn", i + 1);
    }

    // Walking state is genuine native state, not a parent-generated peer pose.
    await pages[1].bringToFront();
    await send(pages[1], true, await sync(1));
    await frames[1].waitForFunction("roomVisual.isActive()", undefined, { polling: 100 });
    await frames[1].evaluate("toggleVehicle();stepGame(1,600)");
    await expect.poll(async () => (await current(pages[1])).mode).toBe("foot");
    const foot = await current(pages[1]);
    await sync(1, foot);
    await pages[0].bringToFront();
    await send(pages[0], true, await sync(0));
    await frames[0].waitForFunction(
      "roomVisual.peers.values().next().value?.target.mode==='foot'",
      undefined,
      { polling: 100 },
    );
    const walking = (await frames[0].evaluate(`(() => {
      const peer=roomVisual.peers.values().next().value,slot=peer.target.slot;
      const meshes=pedestrianMeshes[(slot-1)%pedestrianMeshes.length];
      const original=drawMesh;let draws=0;
      drawMesh=(mesh,matrix)=>{
        if(meshes.includes(mesh)&&Math.hypot(matrix[12]-peer.x,matrix[14]-peer.z)<.01) draws++;
        return original(mesh,matrix);
      };
      try{for(let i=0;i<3 && !draws;i++)stepGame(1);}finally{drawMesh=original;}
      return {target:peer.target,draws,error:gl.getError()};
    })()`)) as { target: Pose; draws: number; error: number };
    assert.ok(Math.abs(walking.target.x - foot.x) <= 0.000501);
    assert.ok(Math.abs(walking.target.z - foot.z) <= 0.000501);
    assert.ok(walking.draws > 0);
    assert.equal(walking.error, 0);
    console.info("Neonhain fixture: actual WebGL peer pedestrian drawn");

    await stopHeartbeat();
    assert.equal(await rpc(1, { action: "leave", room: a.id, lease: a.lease }), true);
    assert.equal(await rpc(2, { action: "sync", room: b.id, lease: b.lease }), null);
    for (const [i, page] of pages.entries()) {
      await send(page, false, { peers: [], version: 0 });
      await frames[i].waitForFunction("roomVisual.peers.size===0", undefined, { polling: 100 });
    }
    await db.exec(
      "update neonhain_room_private_v2.pilot_config set enabled=false,sync_budget_left=0",
    );
    assert.equal(await rpc(1, { action: "status" }), false);
    assert.deepEqual(pageErrors, []);
    console.info("Neonhain fixture: host closure, peer cleanup and pilot rollback verified");
  } finally {
    if (keepAlive !== undefined) clearInterval(keepAlive);
    await heartbeat;
    await Promise.all(contexts.map((context) => context.close()));
    await db.close();
  }
});
