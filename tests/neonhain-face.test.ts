import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { NEONHAIN_FACE_DEFAULT, parseNeonhainFace } from "../src/lib/neonhain-face.ts";

const html = readFileSync("private-game-preview/neonhain-city-drive.html", "utf8");
const config = html.slice(
  html.indexOf("const NEON_FACE_COLORS"),
  html.indexOf("function buildNeonFaceVertices"),
);
const derive = html.slice(
  html.indexOf("function derivedNeonFace("),
  html.indexOf("function setNeonFaceDraft("),
);
const codes = html.slice(
  html.indexOf("function encodeNeonFace("),
  html.indexOf('document.getElementById("face-code-create")'),
);
const sandbox = vm.createContext({ btoa, atob });
const faceApi = vm.runInContext(
  config + derive + codes + "\n({parseNeonFace,derivedNeonFace,encodeNeonFace,decodeNeonFace})",
  sandbox,
);
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

test("face codes round trip only bounded appearance parameters", () => {
  const valid = { ...NEONHAIN_FACE_DEFAULT, headWidth: 119, eyes: 82 };
  const code = faceApi.encodeNeonFace({ ...valid, photo: "private" });
  assert.match(code, /^NHF1:[A-Za-z0-9_-]+$/);
  assert.deepEqual(plain(faceApi.decodeNeonFace(code)), valid);
  assert.equal(faceApi.decodeNeonFace("NHF1:" + "a".repeat(300)), null);
  assert.equal(faceApi.decodeNeonFace("NHF1:!"), null);
  for (const invalid of [{ ...valid, nose: 121 }, { ...valid, iris: "#123456" }, {}]) {
    assert.equal(faceApi.parseNeonFace(invalid), null);
    assert.equal(parseNeonhainFace(invalid), null);
  }
  assert.deepEqual(plain(faceApi.parseNeonFace(valid)), parseNeonhainFace(valid));
});

test("photo landmark approximation adjusts only supported geometry and rejects bad measurements", () => {
  const base = { ...NEONHAIN_FACE_DEFAULT, mouth: 110 };
  const result = faceApi.derivedNeonFace(base, 90, 100, 30);
  assert.ok(result.headWidth > 100 && result.headHeight < 100);
  assert.ok(result.eyes < 100);
  assert.equal(result.mouth, 110);
  assert.equal(result.skin, base.skin);
  assert.equal(faceApi.derivedNeonFace(base, -1, 100, 10), null);
  assert.equal(faceApi.derivedNeonFace(base, 5, 100, 1), null);
});

test("same generated face is shown in preview and actual player mesh; no photo networking", () => {
  assert.match(html, /buildNeonFaceVertices\(vertices,0,playerFaceDraft\)/);
  assert.match(html, /if\(face\)buildNeonFaceVertices\(a,1.53,face\)/);
  assert.match(
    html,
    /playerPedestrianMesh\(carrying \? 4 : EAST_OUTFITS\[eastOutfit\].mesh, pose\)/,
  );
  assert.match(
    html,
    /if\(player\)\{\s*\/\/ Player-only seams, belt, stitched cargo pocket and shoulder bag/,
  );
  assert.match(html, /createImageBitmap\(file\)/);
  assert.match(html, /new window.FaceDetector\(/);
  assert.match(html, /faceMarkers.push\(\[x,y\]\)/);
  assert.doesNotMatch(html, /\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB/i);
});

test("changing jaw, eyes, nose, mouth and palette changes the actual geometry calls", () => {
  const builder = html.slice(
    html.indexOf("function buildNeonFaceVertices("),
    html.indexOf("let playerFace = null"),
  );
  const geometry = vm.createContext({
    personForm: (target: unknown[], ...args: unknown[]) => target.push(["form", ...args]),
    pushBox: (target: unknown[], ...args: unknown[]) => target.push(["box", ...args]),
  });
  const build = vm.runInContext(builder + "\n(buildNeonFaceVertices)", geometry);
  const a: unknown[] = [];
  const b: unknown[] = [];
  build(a, 0, NEONHAIN_FACE_DEFAULT);
  build(b, 0, {
    ...NEONHAIN_FACE_DEFAULT,
    jaw: 80,
    eyes: 120,
    nose: 113,
    mouth: 110,
    skin: "#795444",
  });
  assert.equal(a.length, b.length);
  assert.notDeepEqual(plain(a), plain(b));
  assert.ok(JSON.stringify(b).includes("#795444"));
});
