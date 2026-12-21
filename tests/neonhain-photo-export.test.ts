import assert from "node:assert/strict";
import test from "node:test";

import { readNeonhainPhoto } from "../src/lib/neonhain-photo-export.ts";

const source = { name: "" } as unknown as Window;
const pixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function request(png: string, origin = "null", sender = source) {
  return {
    origin,
    source: sender,
    data: { type: "alo:neonhain:photo-export:v1", png },
  } as MessageEvent;
}

test("Neonhain export accepts only bounded PNG bytes from the current opaque frame", () => {
  const match = readNeonhainPhoto(request(pixel), source);
  assert.ok(match);
  assert.deepEqual(Array.from(match.slice(0, 4)), [137, 80, 78, 71]);
  assert.equal(readNeonhainPhoto(request(pixel, "https://alo-web.lovable.app"), source), null);
  assert.equal(readNeonhainPhoto(request(pixel), {} as Window), null);
  assert.equal(readNeonhainPhoto(request("data:text/html;base64,AAAA"), source), null);
  assert.equal(readNeonhainPhoto(request(pixel + "A".repeat(821_000)), source), null);
});
