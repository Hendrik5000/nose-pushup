import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildMiraFollowups } from "../src/lib/mira-followup-suggestions.ts";
test("at most three locally selected optional actions change with the conversation context", () => {
  const generic = buildMiraFollowups(
    "Was ist das?",
    "Das ist eine kurze, aber vollständige fachliche Erklärung.",
  );
  const plan = buildMiraFollowups(
    "Erstelle einen Wochenplan",
    "Hier ist eine Checkliste mit einigen Schritten.",
  );
  const compare = buildMiraFollowups(
    "Vergleiche diese Optionen",
    "Hier sind die Vor- und Nachteile der beiden Optionen.",
  );
  assert.equal(generic.length, 3);
  assert.equal(plan.length, 3);
  assert.equal(compare.length, 3);
  assert.equal(plan[0].id, "steps");
  assert.equal(compare[0].id, "pros");
  assert.notEqual(generic[0].id, plan[0].id);
});
test("empty, short or untrusted text cannot inject new prompt content; refusals retain safe alternative", () => {
  assert.deepEqual(buildMiraFollowups(null, ""), []);
  assert.deepEqual(buildMiraFollowups("x", "Kurz."), []);
  const actions = buildMiraFollowups(
    "SECRET123",
    "Ich kann dir nicht dabei helfen und biete eine sichere Alternative an. SECRET123",
  );
  assert.equal(actions[0].id, "safe");
  assert.ok(actions.every((action) => !action.prompt.includes("SECRET123")));
  const english = buildMiraFollowups(
    "Compare",
    "Here is a detailed comparison of your options.",
    "en",
  );
  assert.equal(english[0].label, "Pros and cons");
});
test("composer only receives an optional draft and does not send an answer or overwrite current typing", () => {
  const page = readFileSync(
    new URL("../src/components/mira/SuperAiPage.tsx", import.meta.url),
    "utf8",
  );
  const component = readFileSync(
    new URL("../src/components/mira/MiraFollowupSuggestions.tsx", import.meta.url),
    "utf8",
  );
  assert.equal((page.match(/\{renderConversationTools\(\)\}/g) ?? []).length, 2);
  assert.match(page, /const followups = renderFollowups\(\);[\s\S]*?<details[\s\S]*?\{followups\}/);
  assert.match(
    page,
    /inputRef\.current\.trim\(\) \|\| sendingRef\.current \|\| loading \|\| attachments.length/,
  );
  assert.match(component, /nur als Entwurf/);
  assert.doesNotMatch(component, /fetch\(|send\(/);
});
