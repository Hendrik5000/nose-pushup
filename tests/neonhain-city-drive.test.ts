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
    "\n;globalThis.__game = { updateCar, state, colliders: city.colliders, roadCenters };";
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
      input: { gas: boolean; brake: boolean; left: boolean; right: boolean };
    };
    colliders: Array<{ x: number; z: number; w: number; d: number }>;
    roadCenters: number[];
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
  state.heading = Math.PI; // Fahrt in -z-Richtung auf das Gebäude zu
  state.speed = 40;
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
  state.heading = Math.PI; // Fahrt in -z-Richtung auf den Marker zu
  state.speed = 6;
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
