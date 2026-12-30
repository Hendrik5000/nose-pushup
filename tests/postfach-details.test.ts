import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("long notification text is collapsible without replacing the list or changing an item", () => {
  const component = readFileSync("src/components/postfach/PostfachItemBody.tsx", "utf8");
  const page = readFileSync("src/components/postfach/PostfachPage.tsx", "utf8");
  assert.match(component, /WebkitLineClamp: 3/);
  assert.match(component, /scrollHeight > paragraph.clientHeight \+ 1/);
  assert.match(component, /aria-expanded=\{expanded\}/);
  assert.match(component, /\{body\}/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|markRead|\.remove\(/);
  const card = readFileSync("src/components/postfach/PostfachItemCard.tsx", "utf8");
  assert.ok(card.includes("<PostfachItemBody key={body} body={body} />"));
  assert.equal(page.split("key={`${ownerEpoch}:${item.id}`}").length - 1, 2);
});
