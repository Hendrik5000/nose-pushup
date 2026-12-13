import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import vm from "node:vm";

const html = readFileSync(
  resolve(process.cwd(), "private-game-preview/neonhain-city-drive.html"),
  "utf8",
);

const scriptMatch = /<script>(.*)<\/script>/s.exec(html);
const inlineJs = scriptMatch ? scriptMatch[1] : "";

test("Neonhain City Drive: Alo-Branding, CSP und server-only-Marker", () => {
  assert.match(html, /<title>Neonhain City Drive — Alo-Spiel<\/title>/);
  assert.match(html, /neonhain-city-drive-server-only-v1/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /Alo Arcade/);
  assert.match(html, /Alo-Spiel · Alo-Konto erforderlich/);
  assert.match(html, /Geschützte Auslieferung/);
  assert.match(html, /Spielstand nur für diese Sitzung/);
});

test("Neonhain City Drive: keine externen Assets, kein Netzwerk, kein Speicher-Zugriff", () => {
  assert.doesNotMatch(html, /https?:\/\/|\bfetch\s*\(|XMLHttpRequest|WebSocket/i);
  assert.doesNotMatch(html, /<(?:img|svg|audio|video|iframe)\b|data:image|@font-face/i);
  assert.doesNotMatch(html, /AudioContext|webkitAudioContext|\.play\s*\(/i);
  assert.doesNotMatch(html, /localStorage|sessionStorage|indexedDB/i);
});

test("Neonhain City Drive: eigene Welt, Bezirke, HUD und Steuerung sind verankert", () => {
  for (const marker of [
    "Neonhain City Drive",
    "Funkwerk",
    "Hafenkante",
    "Lindenring",
    "Kupferviertel",
    "Spiel starten",
    "Weiterfahren",
    "Neu starten",
    "Pause",
    "Grafikqualität",
    "quality-select",
    "function buildCity",
    "function updateCar",
    "function updateTraffic",
    "function updateParticles",
    "function spawnParticles",
    "function chooseNextWaypoint",
    "function resetCarOnRoad",
    "function mat4Tilt",
    "buildTrafficCar",
    "Recast Navigation",
    "Effekseer",
    "Leertaste Handbremse",
    "key-handbrake",
    "function drawMinimap",
    "function placeMarker",
    "mulberry32",
    "speed-value",
    "state-value",
    "score-value",
    "mission-value",
    "minimap",
    "webglcontextlost",
    "touch",
  ]) {
    assert.ok(html.includes(marker), `Spielfeature sollte enthalten sein: ${marker}`);
  }
});

test("Neonhain City Drive: Inline-Skript ist gültiges JavaScript", () => {
  assert.ok(inlineJs.length > 1000, "das Spiel sollte ein echtes Inline-Skript haben");
  new vm.Script(inlineJs, { filename: "neonhain-city-drive-inline.js" });
});

/**
 * Logik-Smoke-Test: Das Spiel-Skript läuft in einer vm-Sandbox mit DOM-/GL-Stubs.
 * Bewiesen wird echte Fahrphysik: Beschleunigung bewegt das Auto, Kollisionen
 * drücken es aus Gebäuden heraus, und Checkpoints erhöhen den Punktestand.
 */
function runGameSandbox() {
  const classList = () => {
    const set = new Set<string>();
    return {
      add: (name: string) => set.add(name),
      remove: (name: string) => set.delete(name),
      toggle: (name: string) => (set.has(name) ? set.delete(name) : set.add(name)),
      contains: (name: string) => set.has(name),
    };
  };
  const glStub = {
    ARRAY_BUFFER: 34962,
    BACK: 1029,
    BLEND: 3042,
    COLOR_BUFFER_BIT: 16384,
    COMPILE_STATUS: 35713,
    CULL_FACE: 2884,
    DEPTH_BUFFER_BIT: 256,
    DEPTH_TEST: 2929,
    FLOAT: 5126,
    FRAGMENT_SHADER: 35632,
    LINK_STATUS: 35714,
    ONE_MINUS_SRC_ALPHA: 771,
    SRC_ALPHA: 770,
    STATIC_DRAW: 35044,
    TRIANGLES: 4,
    VERTEX_SHADER: 35633,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => "",
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    createBuffer: () => ({}),
    bindBuffer: () => {},
    bufferData: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    useProgram: () => {},
    uniform1f: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    uniformMatrix4fv: () => {},
    viewport: () => {},
    enable: () => {},
    disable: () => {},
    clearColor: () => {},
    clear: () => {},
    depthMask: () => {},
    blendFunc: () => {},
    cullFace: () => {},
    drawArrays: () => {},
  };
  const ctx2dStub = {
    fillStyle: "",
    fillRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    arc: () => {},
    fill: () => {},
    moveTo: () => {},
    lineTo: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    drawImage: () => {},
  };
  const makeElement = (id: string) => ({
    id,
    textContent: "",
    hidden: false,
    value: id === "quality-select" ? "0.85" : "",
    width: 300,
    height: 300,
    style: {},
    classList: classList(),
    addEventListener: () => {},
    getContext(type: string) {
      if (type === "2d") return ctx2dStub;
      return id === "scene" ? glStub : null;
    },
  });
  const documentStub = {
    hidden: false,
    body: { classList: classList() },
    getElementById: (id: string) => makeElement(id),
    createElement: () => makeElement("offscreen"),
    addEventListener: () => {},
  };
  const context = {
    document: documentStub,
    window: {
      addEventListener: () => {},
      matchMedia: () => ({ matches: false }),
      devicePixelRatio: 1,
    },
    navigator: {},
    performance: { now: () => 0 },
    requestAnimationFrame: () => 0,
    console,
    globalThis: {},
  };
  context.globalThis = context;
  const exposure =
    "\n;globalThis.__game = { updateCar, updateTraffic, updateParticles, resetCarOnRoad, state, colliders: city.colliders, roadCenters, trafficCars, particles };";
  vm.runInNewContext(inlineJs + exposure, context, {
    filename: "neonhain-city-drive-sandbox.js",
  });
  return context.__game as {
    updateCar: (dt: number) => void;
    state: {
      phase: string;
      x: number;
      z: number;
      heading: number;
      speed: number;
      damage: number;
      score: number;
      checkpoints: number;
      marker: { x: number; z: number };
      input: { gas: boolean; brake: boolean; left: boolean; right: boolean; handbrake: boolean };
      vx: number;
      vz: number;
      roll: number;
      pitch: number;
    };
    colliders: Array<{ x: number; z: number; w: number; d: number }>;
    roadCenters: number[];
    trafficCars: Array<{
      x: number;
      z: number;
      heading: number;
      waypoint: { x: number; z: number };
      waypointHeading: number;
      speed: number;
      target: number;
      stopTimer: number;
    }>;
    updateTraffic: (dt: number) => void;
    updateParticles: (dt: number) => void;
    resetCarOnRoad: () => void;
    particles: Array<{ kind: string; life: number; maxLife: number }>;
  };
}

test("Neonhain City Drive: Gas gibt Speed und bewegt das Auto vorwärts", () => {
  const { updateCar, state } = runGameSandbox();
  state.phase = "running";
  const startX = state.x;
  const startZ = state.z;
  state.input.gas = true;
  updateCar(0.5);
  updateCar(0.5);
  assert.ok(state.speed > 0, "Gas muss Speed aufbauen");
  const moved = Math.hypot(state.x - startX, state.z - startZ);
  assert.ok(moved > 1, `Auto muss sich bewegen (bewegt: ${moved})`);
});

test("Neonhain City Drive: Kollision drückt das Auto aus einem Gebäude heraus", () => {
  const { updateCar, state, colliders } = runGameSandbox();
  state.phase = "running";
  const box = colliders[0];
  assert.ok(box, "die Stadt muss Kollisions-Boxen haben");
  // Auto 3 Einheiten vor die Gebäudekante setzen und mit Tempo hineinfahren
  const centerX = (box.x0 + box.x1) / 2;
  state.x = centerX;
  state.z = box.z1 + 3;
  state.heading = Math.PI; // Front zeigt in -z-Richtung auf das Gebäude
  state.vx = 0;
  state.vz = -40; // volle Fahrt Richtung Gebäude
  for (let step = 0; step < 20; step += 1) {
    updateCar(0.05);
  }
  const closestX = Math.max(box.x0, Math.min(state.x, box.x1));
  const closestZ = Math.max(box.z0, Math.min(state.z, box.z1));
  const distance = Math.hypot(state.x - closestX, state.z - closestZ);
  assert.ok(distance >= 2.3, `Auto muss aus dem Gebäude gedrückt sein (Abstand: ${distance})`);
  assert.ok(state.damage > 0, "Kollision muss Schaden verursachen");
});

test("Neonhain City Drive: Checkpoint-Erreichen gibt Punkte und neuen Marker", () => {
  const { updateCar, state } = runGameSandbox();
  state.phase = "running";
  const markerBefore = { ...state.marker };
  state.x = state.marker.x;
  state.z = state.marker.z + 4;
  state.heading = Math.PI; // Front zeigt in -z-Richtung auf den Marker
  state.vx = 0;
  state.vz = -6;
  updateCar(0.1);
  assert.ok(state.score > 0, "Checkpoint muss Punkte geben");
  assert.equal(state.checkpoints, 1, "Checkpoint-Zähler muss steigen");
  const reached = Math.hypot(state.x - state.marker.x, state.z - state.marker.z) < 5.2;
  assert.ok(!reached, "der Marker muss an eine neue Position wandern");
  assert.ok(
    state.marker.x !== markerBefore.x || state.marker.z !== markerBefore.z,
    "Marker-Koordinaten müssen sich ändern",
  );
});

test("Neonhain City Drive: Handbremse erzeugt Drift, normales Grip zieht zur Fahrtrichtung", () => {
  const normal = runGameSandbox();
  const drift = runGameSandbox();
  for (const g of [normal, drift]) {
    g.state.phase = "running";
    g.state.x = 0; // Straßenmitte (roadCenters[3] = 0)
    g.state.z = 0;
    g.state.heading = 0; // Front zeigt +z
    g.state.vx = 0;
    g.state.vz = 20;
    g.state.input.left = true;
  }
  drift.state.input.handbrake = true;
  for (let step = 0; step < 20; step += 1) {
    normal.updateCar(0.05);
    drift.updateCar(0.05);
  }
  const slipAngle = (g: ReturnType<typeof runGameSandbox>) => {
    const v = Math.hypot(g.state.vx, g.state.vz);
    if (v < 0.01) return 0;
    const fx = Math.sin(g.state.heading);
    const fz = Math.cos(g.state.heading);
    const cross = Math.abs((g.state.vx * fz - g.state.vz * fx) / v);
    return Math.asin(Math.max(-1, Math.min(1, cross)));
  };
  assert.ok(
    slipAngle(drift) > slipAngle(normal),
    `Handbremse muss mehr Drift erlassen (drift: ${slipAngle(drift)}, normal: ${slipAngle(normal)})`,
  );
});

test("Neonhain City Drive: Gewichtstransfer-Optik neigt das Auto in Kurven", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 0;
  g.state.z = 0;
  g.state.heading = 0;
  g.state.vx = 8; // Querfahrtempo relativ zur Front (+z) erzeugt Seitenneigung
  g.state.vz = 0;
  for (let step = 0; step < 20; step += 1) {
    g.updateCar(0.05);
  }
  assert.notEqual(g.state.roll, 0, "Seitenneigung sollte sich einstellen");
  assert.ok(Math.abs(g.state.roll) <= 0.09, "Seitenneigung bleibt begrenzt");
});

test("Neonhain City Drive: Reset setzt auf die nächste Straßenmitte und stoppt", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 5;
  g.state.z = 7;
  g.state.vx = 10;
  g.state.vz = 5;
  g.resetCarOnRoad();
  const onRoad = g.roadCenters.includes(g.state.x) || g.roadCenters.includes(g.state.z);
  assert.ok(onRoad, "Auto muss auf einer Straßenachse landen");
  assert.equal(g.state.vx, 0);
  assert.equal(g.state.vz, 0);
  assert.equal(g.state.speed, 0);
});

test("Neonhain City Drive: Verkehr fährt, bremst vor dem Spieler und Kollisionen schaden", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  assert.ok(g.trafficCars.length >= 4, "es muss Verkehr in der Stadt geben");
  const npc = g.trafficCars[0];
  // Spieler weit weg: NPC fährt an und kommt voran
  g.state.x = 500;
  g.state.z = 500;
  npc.stopTimer = 0;
  npc.speed = 0;
  const xBefore = npc.x;
  const zBefore = npc.z;
  for (let step = 0; step < 60; step += 1) {
    g.updateTraffic(0.016);
  }
  assert.ok(npc.speed > 0, "NPC muss anfahren");
  assert.ok(Math.hypot(npc.x - xBefore, npc.z - zBefore) > 1, "NPC muss sich fortbewegen");
  // Spieler direkt auf der Vorschau-Position: NPC bremst
  npc.speed = npc.target;
  g.state.x = npc.x + Math.sin(npc.heading) * 6;
  g.state.z = npc.z + Math.cos(npc.heading) * 6;
  g.updateTraffic(0.1);
  assert.ok(npc.speed < npc.target, "NPC muss vor dem Spieler bremsen");
  // Anrempeln: Schaden für den Spieler, NPC stoppt kurz
  g.state.x = npc.x + 4;
  g.state.z = npc.z;
  g.state.vx = -30;
  g.state.vz = 0;
  const damageBefore = g.state.damage;
  g.updateTraffic(0.016);
  assert.ok(g.state.damage > damageBefore, "Zusammenstoß muss Schaden verursachen");
  assert.ok(npc.stopTimer > 0, "gerammter NPC hält kurz an");
});

test("Neonhain City Drive: Wegpunkt-Navigation — NPC biegt an der Stadtgrenze deterministisch ab", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 500;
  g.state.z = 500;
  const npc = g.trafficCars[0];
  // NPC fährt +x auf die Eck-Kreuzung (roadCenters[6], roadCenters[6]) zu:
  // geradeaus verlässt die Stadt, rechts raus — nur links (−x) bleibt übrig.
  const nodeX = g.roadCenters[6];
  const nodeZ = g.roadCenters[6];
  npc.x = nodeX - 6;
  npc.z = nodeZ - 3.5;
  npc.heading = Math.PI / 2;
  npc.waypointHeading = Math.PI / 2;
  npc.waypoint = {
    x: nodeX + Math.cos(Math.PI / 2) * 3.5,
    z: nodeZ - Math.sin(Math.PI / 2) * 3.5,
  };
  npc.speed = npc.target;
  npc.stopTimer = 0;
  for (let step = 0; step < 400; step += 1) {
    g.updateTraffic(0.016);
    assert.ok(Math.abs(npc.x) <= 160 && Math.abs(npc.z) <= 160, "NPC bleibt im Stadtgebiet");
  }
  assert.ok(
    Math.cos(npc.heading) < -0.9,
    "NPC muss an der Grenze abbiegen und nun in -z-Richtung fahren",
  );
  assert.ok(npc.z < nodeZ, "NPC ist auf der neuen Straße angekommen");
});

test("Neonhain City Drive: Kollisionen erzeugen Funken, Handbremsen Drift-Rauch, Pool ist begrenzt", () => {
  const g = runGameSandbox();
  g.state.phase = "running";
  g.state.x = 0;
  g.state.z = 0;
  g.state.heading = 0;
  g.state.vx = 0;
  g.state.vz = 30;
  g.state.input.handbrake = true;
  for (let step = 0; step < 6; step += 1) {
    g.updateCar(0.05);
  }
  assert.ok(
    g.particles.some((p) => p.kind === "smoke"),
    "Handbremsen-Rauch sollte entstehen",
  );
  // Funken: mit Tempo in das erste Gebäude fahren
  const box = g.colliders[0];
  g.state.input.handbrake = false;
  g.state.x = (box.x0 + box.x1) / 2;
  g.state.z = box.z1 + 3;
  g.state.heading = Math.PI;
  g.state.vx = 0;
  g.state.vz = -40;
  for (let step = 0; step < 20; step += 1) {
    g.updateCar(0.05);
  }
  assert.ok(
    g.particles.some((p) => p.kind === "spark"),
    "Kollisions-Funken sollten entstehen",
  );
  // Pool-Obergrenze: Partikel verschwinden wieder
  for (let step = 0; step < 120; step += 1) {
    g.updateParticles(0.1);
  }
  assert.ok(g.particles.length < 120, "Partikel-Pool darf nicht unbegrenzt wachsen");
  assert.ok(g.particles.length >= 0);
});
