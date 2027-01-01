import assert from "node:assert/strict";
import test from "node:test";
import { isLocalMiraEntryCommand } from "../src/lib/mira-action-cards.ts";
import { miraPictures } from "../src/lib/mira-pictures.ts";
import {
  findMiraSkills,
  MIRA_SKILLS,
  miraPageQuestions,
  openMiraText,
} from "../src/lib/mira-start.ts";

test("the mark in a text becomes the place to go on writing", () => {
  assert.deepEqual(openMiraText("| Stunden geschlafen"), {
    value: " Stunden geschlafen",
    caret: 0,
  });
  assert.deepEqual(openMiraText("Weck mich um |"), { value: "Weck mich um ", caret: 13 });
  assert.deepEqual(openMiraText("ohne"), { value: "ohne", caret: 4 });
});

test("the slash finds skills by name first and only while it stands alone", () => {
  assert.equal(findMiraSkills("Hallo"), null);
  assert.equal(findMiraSkills("/wasser 3"), null);
  assert.equal(findMiraSkills("/")?.length, MIRA_SKILLS.length + 1);
  assert.equal(findMiraSkills("/", false)?.length, MIRA_SKILLS.length);
  assert.equal(findMiraSkills("/Üb")?.[0].id, "uebersetzen");
  assert.equal(findMiraSkills("/trink")?.[0].id, "wasser");
  assert.deepEqual(findMiraSkills("/xyz"), []);
  assert.equal(new Set(MIRA_SKILLS.map(({ id }) => id)).size, MIRA_SKILLS.length);
  for (const skill of MIRA_SKILLS)
    assert.equal([skill.text, skill.open, skill.tool].filter(Boolean).length, 1, skill.id);
});

test("all built-in tools are reachable without replacing other commands", () => {
  const all = findMiraSkills("/werkzeug")!;
  assert.equal(all.length, 42);
  assert.equal(new Set(all.map(({ id }) => id)).size, 42);
  assert.ok(all.every((skill) => !!skill.catalogue && !skill.open && !skill.text));
  assert.equal(findMiraSkills("/werkzeug PDF")?.[0].catalogue?.id, "pdf");
  assert.ok(findMiraSkills("/pdf")?.some((skill) => skill.catalogue?.id === "pdf"));
  assert.equal(findMiraSkills("/werkzeug Maximalkraft")?.[0].catalogue?.id, "max");
  assert.equal(findMiraSkills("/werkzeug PDF", false), null);
  assert.equal(findMiraSkills("/code test"), null);
  assert.deepEqual(findMiraSkills("/werkzeug darts"), []);
});

test("offered values are ones that Mira understands on the device", () => {
  for (const id of ["wasser", "training"])
    assert.ok(
      isLocalMiraEntryCommand(openMiraText(MIRA_SKILLS.find((s) => s.id === id)!.text!).value),
    );
  assert.ok(isLocalMiraEntryCommand(miraPageQuestions("/health").questions[0]));
  assert.equal(miraPageQuestions("/workout/pushup").page, "Training");
  assert.equal(miraPageQuestions("/irgendwo").page, "Alo");
});

test("pictures come from the chats, newest first, each once and only from the provider", () => {
  const image = (url: string) => ({
    role: "assistant" as const,
    content: "",
    media: { id: "1", capability: "image" as never, model: "m", kind: "image" as const, url },
  });
  const chat = (id: string, updatedAt: string, messages: never[]) => ({
    id,
    title: id,
    updatedAt,
    messages,
  });
  const pictures = miraPictures([
    chat("alt", "2026-12-01", [
      { role: "user", content: "Ein Hund" },
      image("https://im.runware.ai/a.png"),
    ] as never[]),
    chat("neu", "2026-12-02", [
      image("https://im.runware.ai/b.png"),
      image("https://im.runware.ai/a.png"),
      image("https://example.com/c.png"),
      image("javascript:alert(1)"),
    ] as never[]),
  ]);
  assert.deepEqual(
    pictures.map(({ url, chatId }) => [url.slice(-5), chatId]),
    [
      ["a.png", "neu"],
      ["b.png", "neu"],
    ],
  );
});
