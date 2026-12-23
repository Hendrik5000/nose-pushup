import test from "node:test";
import assert from "node:assert/strict";
import {
  browserLinkPolicy,
  containsPrivateBrowserAddress,
  looksLikeBrowserAddress,
  normalizeBrowserAddress,
} from "../src/lib/browser-link-privacy";

test("private parameters, fragments and account links bypass previews", () => {
  for (const address of [
    "https://example.com/doc?token=test",
    "https://example.com/doc#access_token=example",
    "https://example.com/password-reset",
    "https://example.com/%69nvite/abc",
    "https://example.com/s/abcdef0123456789abcdef012345",
    "http://127.0.0.1:8080/a",
    "https://0x7f000001/a",
    "http://[::1]/a",
    "https://host.local/a",
    "https://example.com:8443/path",
    "https://youtube.com/watch?v=abcdefghijk&token=test",
  ])
    assert.equal(browserLinkPolicy(address).kind, "direct", address);
});
test("rejects embedded credentials and non-web protocols", () => {
  for (const address of [
    "https://user:secret@example.com",
    "javascript:alert(1)",
    "file:///tmp/x",
    "no-url",
  ])
    assert.equal(browserLinkPolicy(address).kind, "invalid", address);
});
test("regular public pages and simple public video IDs preserve previews", () => {
  for (const address of [
    "https://example.com/news",
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk",
  ])
    assert.equal(browserLinkPolicy(address).kind, "preview", address);
});

test("bare private addresses are not passed to search", () => {
  for (const address of [
    "example.com?token=synthetic",
    "example.com#fragment",
    "localhost:8080/a",
    "file:///tmp/x",
    "javascript:alert(1)",
  ]) {
    assert.equal(looksLikeBrowserAddress(address), true);
    assert.notEqual(browserLinkPolicy(normalizeBrowserAddress(address)).kind, "preview");
  }
  for (const search of ["Wie geht es dir?", "Wetter Rhede", "3. Mai"]) {
    assert.equal(looksLikeBrowserAddress(search), false);
  }
});

test("private links in text are recognized without mistaking version numbers for addresses", () => {
  for (const value of [
    "suche example.com?token=synthetic",
    "Bitte [öffnen](https://example.com/a?token=synthetic)",
    "https://example.com/a#secret",
  ]) {
    assert.equal(containsPrivateBrowserAddress(value), true);
  }
  assert.equal(containsPrivateBrowserAddress("Neue Version 1.2 von App 2.3"), false);
  assert.equal(containsPrivateBrowserAddress("suche auf https://example.com/news"), false);
});
