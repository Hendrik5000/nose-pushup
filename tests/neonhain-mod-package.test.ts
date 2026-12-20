import assert from "node:assert/strict";
import test from "node:test";
import {
  NEONHAIN_MOD_MAX_BYTES,
  parseNeonhainModPackage as parse,
} from "../src/lib/neonhain-mod-package";

test("v1 accepts only local presets and returns immutable cosmetic data", () => {
  for (const palette of ["funkwerk", "hafenkante", "lindenring", "kupferviertel"]) {
    const data = { version: 1, palette };
    assert.deepEqual(parse(JSON.stringify(data)), data);
  }
  for (const layoutPreset of ["track", "buttons"]) {
    const data = { layoutPreset, version: 1, palette: "funkwerk", signText: "Café & Bäckerei 24" };
    const mod = parse(JSON.stringify(data, null, 2));
    assert.deepEqual(mod, data);
    assert.ok(Object.isFrozen(mod));
  }
  const signText = "Ö".repeat(32);
  assert.equal(parse(JSON.stringify({ version: 1, signText })).signText, signText);
});

test("rejects malformed, unversioned, duplicate and ambiguous objects", () => {
  for (const json of [
    "",
    "{",
    "null",
    "true",
    "1",
    "[]",
    "{}",
    '{"version":1}',
    '{"palette":"funkwerk"}',
    '{"version":2,"version":1,"signText":"Tor"}',
    String.raw`{"version":1,"palette":"unknown","pal\u0065tte":"funkwerk"}`,
    '{"version":1,"signText":"Tor","__proto__":{}}',
    '{"version":1,"signText":"Tor"}{}',
  ])
    assert.throws(() => parse(json), Error, json);
  assert.throws(
    () => parse({ toString: () => '{"version":1,"signText":"Tor"}' } as unknown as string),
    TypeError,
  );
});

test("requires the literal version 1 even when JSON.parse would round a number to 1", () => {
  for (const version of ["1.00000000000000000001", "1.0", "1e0"]) {
    assert.throws(() => parse(`{"signText":"1","version":${version}}`));
  }
  assert.equal(parse('{"signText":"1", "version" : 1 }').version, 1);
});

test("rejects the whole package on unknown fields, wrong types or unsupported presets", () => {
  const valid = { version: 1, signText: "Nord-Tor" };
  for (const version of [null, 0, 2, "1", true]) {
    assert.throws(() => parse(JSON.stringify({ ...valid, version })));
  }
  for (const key of [
    "constructor",
    "prototype",
    "script",
    "html",
    "css",
    "url",
    "speed",
    "extra",
  ]) {
    assert.throws(() => parse(JSON.stringify({ ...valid, [key]: "test" })));
  }
  for (const key of ["palette", "signText", "layoutPreset"]) {
    for (const value of [
      null,
      1,
      false,
      ["track"],
      { url: "file:///test" },
      "https://example.invalid",
      "",
    ]) {
      assert.throws(() => parse(JSON.stringify({ ...valid, [key]: value })));
    }
  }
  for (const field of [
    { palette: "#ff0000" },
    { palette: "Funkwerk" },
    { layoutPreset: "custom" },
  ]) {
    assert.throws(() => parse(JSON.stringify({ ...valid, ...field })));
  }
});

test("signs reject markup, references, control characters and oversized text", () => {
  for (const signText of [
    " ",
    "A".repeat(33),
    "Tor\n",
    "Tor\u0000",
    "Tor\u202e",
    "<b>Text</b>",
    "url(image)",
    "javascript:alert(1)",
    "data:text/html,test",
    "example.invalid",
    "//example.invalid",
    "../image",
  ])
    assert.throws(() => parse(JSON.stringify({ version: 1, signText })));
  assert.throws(() => parse(String.raw`{"version":1,"signText":"\u003cscript\u003e"}`));
});

test("checks UTF-8 bytes before parsing, including whitespace and multibyte text", () => {
  const json = '{"version":1,"signText":"Café"}';
  const exact = json.padEnd(NEONHAIN_MOD_MAX_BYTES - 1);
  assert.equal(Buffer.byteLength(exact), 1024);
  assert.equal(parse(exact).signText, "Café");
  assert.throws(() => parse(exact + " "), /zu groß/);
  assert.throws(() => parse("[".repeat(1025)), /zu groß/);
});
