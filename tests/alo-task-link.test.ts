import test from "node:test";
import assert from "node:assert/strict";
import {
  privateTaskLink,
  parsePrivateTaskHash,
  isPrivateTaskLinkId,
} from "../src/lib/alo-task-link";

const id = "ce653716-543b-4aba-8e69-4798f948b804";
test("private task link includes only an ordinary UUID in the fragment", () => {
  const link = privateTaskLink("https://alo-web.lovable.app", id);
  assert.equal(link, `https://alo-web.lovable.app/ai#alo-aufgabe=${id}`);
  const url = new URL(link ?? "");
  assert.equal(url.search, "");
  assert.equal(url.pathname, "/ai");
  assert.equal(parsePrivateTaskHash(url.pathname, url.hash), id);
  assert.equal(privateTaskLink("https://alo-web.lovable.app/path", id), null);
  assert.equal(privateTaskLink("javascript:alert(1)", id), null);
});
test("no arbitrary or account-bearing identifiers accepted in copied links or address fragments", () => {
  for (const bad of [
    "",
    "title",
    id + "/other",
    id + "?owner=a",
    id + "#token",
    id.toUpperCase(),
    "%" + id,
  ])
    assert.equal(isPrivateTaskLinkId(bad), false, bad);
  assert.equal(parsePrivateTaskHash("/chat", "#alo-aufgabe=" + id), null);
  assert.equal(parsePrivateTaskHash("/ai", "#alo-aufgaben"), null);
  assert.equal(parsePrivateTaskHash("/ai", "#alo-aufgabe=" + id + "&user=a"), null);
});
