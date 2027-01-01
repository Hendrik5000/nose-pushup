import assert from "node:assert/strict";
import { createSpotlightAccountScope } from "./spotlight-scope.ts";
import { buildMiraFollowups } from "./mira-followup-suggestions.ts";
import { nativeMiraFollowupSnapshot, chooseNativeMiraFollowup } from "./native-mira-followups.js";

const scope = createSpotlightAccountScope();
scope.update("owner-a");
const account = scope.capture("owner-a");
const user = { role: "user", content: "Wie funktioniert meine Berechnung?" };
const answer = {
  role: "assistant",
  content: "Mit dieser Formel kannst du die Berechnung nachvollziehen.",
};
const history = [user, answer];
let context = {
  account,
  owner: "owner-a",
  generation: 1,
  history,
  route: "Mira",
  draft: "",
  blocked: false,
};
const snapshot = nativeMiraFollowupSnapshot(context);
assert.deepEqual(snapshot.options, buildMiraFollowups(user.content, answer.content, "de"));
assert.equal(snapshot.options[0].label, "Einfach erklären");
assert.equal(
  chooseNativeMiraFollowup(snapshot, "explain", context),
  "Erkläre die wichtigsten Schritte deiner letzten Antwort verständlicher.",
);
assert.equal(chooseNativeMiraFollowup(snapshot, "unknown", context), null);
// A UI object supplies only an ID; modified prompt content is never copied.
const tampered = {
  ...snapshot,
  options: snapshot.options.map((o) => ({ ...o, prompt: "SEND SECRET" })),
};
assert.equal(chooseNativeMiraFollowup(tampered, "explain", context), snapshot.options[0].prompt);

for (const patch of [
  { draft: "Already typed" },
  { blocked: true },
  { route: "Nexus" },
  { generation: 2 },
  { owner: "owner-b" },
  { history: [user, { ...answer }] },
  { history: [user, answer, user] },
]) {
  const changed = { ...context, ...patch };
  assert.equal(chooseNativeMiraFollowup(snapshot, "explain", changed), null);
}
assert.equal(nativeMiraFollowupSnapshot({ ...context, history: [user] }), null);
assert.equal(
  nativeMiraFollowupSnapshot({
    ...context,
    history: [user, { role: "assistant", content: "short" }],
  }),
  null,
);
assert.equal(nativeMiraFollowupSnapshot({ ...context, draft: "typing" }), null);
assert.equal(nativeMiraFollowupSnapshot({ ...context, blocked: true }), null);
const original = answer.content;
answer.content = "This was changed while keeping the same answer object.";
assert.equal(chooseNativeMiraFollowup(snapshot, "explain", context), null);
answer.content = original;

// Re-selecting a chat invalidates old generation even if the answer object is
// unchanged; switching A→B→A invalidates the original account epoch.
scope.update("owner-b");
scope.update("owner-a");
assert.equal(chooseNativeMiraFollowup(snapshot, "explain", context), null);
const next = { ...context, account: scope.capture("owner-a") };
assert.equal(chooseNativeMiraFollowup(snapshot, "explain", next), null);
assert.equal(nativeMiraFollowupSnapshot(context), null);
assert.ok(nativeMiraFollowupSnapshot(next));

const samples = [
  ["Erzähl mir davon", "Das ist eine ausführliche Erläuterung über die verschiedenen Aspekte."],
  ["Ein Wochenplan", "Hier findest du eine passende ausführliche Planung für die Woche."],
  ["Vergleich", "Vergleiche die folgenden Optionen anhand ihrer wesentlichen Eigenschaften."],
  ["Fehlercode", "Hier ist die ausführliche Beschreibung der technischen Fehlermeldung."],
  ["Bitte", "Dabei kann ich nicht helfen; ich kann dir jedoch eine sichere Alternative anbieten."],
];
for (const [question, content] of samples) {
  const nextContext = {
    ...next,
    history: [
      { role: "user", content: question },
      { role: "assistant", content },
    ],
  };
  const expected = buildMiraFollowups(question, content, "de");
  const offered = nativeMiraFollowupSnapshot(nextContext);
  assert.deepEqual(offered.options, expected);
  for (const option of expected)
    assert.equal(chooseNativeMiraFollowup(offered, option.id, nextContext), option.prompt);
  assert.ok(expected.every((option) => !option.prompt.includes(content)));
}
console.log(
  "Native Mira follow-ups: exact Web prompts, draft-only choices, route/turn/owner epoch and stale action guards passed",
);
