import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PROVIDERS } from "../src/lib/ai-providers";
import { readOpenRouterReply } from "../src/lib/ai-provider-fetch";
import {
  buildMarketplaceMiraRequest,
  generateMarketplaceManifestDraft,
  parseMarketplaceMiraManifestReply,
  validateMarketplaceAuthoredManifest,
} from "../src/lib/marketplace-authoring";
import { tidyMazeRows } from "../src/lib/marketplace-manifest-tidy";
import { inspectMazeRows } from "../src/lib/marketplace-maze";
import {
  MIRA_ANSWER_CUT_OFF,
  MiraDraftUnusable,
  describeMiraBuildFailure,
} from "../src/lib/mira-failure";
import { PLAYGROUND_IDEAS, buildPlaygroundRequest } from "../src/lib/mira-playground";

const google = DEFAULT_PROVIDERS.find((entry) => entry.id === "google")!;
const question = (index: number) => ({
  prompt: `Frage ${index} über Dortmund?`,
  choices: ["Westfalenpark", "Phoenix-See", "Florianturm", "Zeche Zollern"],
  correctIndex: index % 4,
  explanation: "Das steht so auf jedem Stadtplan.",
});
const quiz = (over: object = {}, game: object = {}) => ({
  schemaVersion: 2,
  name: "Dortmund-Quiz",
  description: "Wie gut kennst du Dortmund?",
  icon: "game",
  blocks: [],
  game: {
    type: "quiz",
    title: "Dortmund-Quiz",
    instructions: "Wähle die richtige Antwort.",
    questions: Array.from({ length: 5 }, (_, index) => question(index)),
    completionMessage: "Glück auf!",
    ...game,
  },
  ...over,
});
const read = (value: unknown) =>
  parseMarketplaceMiraManifestReply(typeof value === "string" ? value : JSON.stringify(value));

test("an app draft gets room for the whole answer, a chat answer keeps its short limit", async (t) => {
  const { runGeminiChat } = await import("../src/lib/gemini.server");
  const sent: { maxOutputTokens: number; responseMimeType?: string }[] = [];
  let finishReason = "STOP";
  t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)).generationConfig);
    const text = finishReason === "STOP" ? JSON.stringify(quiz()) : '{"schemaVersion": 2, "na';
    return Response.json({
      candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason }],
    });
  });
  const run = (authoring: boolean) =>
    runGeminiChat({
      apiKey: "local-test-key-not-a-credential",
      messages: [{ role: "user", content: "Ein Quiz über Dortmund" }],
      systemInstruction: "Nur JSON.",
      task: "general",
      authoring,
    });
  assert.equal(read((await run(true)).reply).game?.questions.length, 5);
  await run(false);
  assert.deepEqual(
    sent.map((config) => [config.maxOutputTokens, config.responseMimeType]),
    [
      [16_384, "application/json"],
      [1200, undefined],
    ],
  );
  finishReason = "MAX_TOKENS";
  await assert.rejects(run(true), { message: MIRA_ANSWER_CUT_OFF });
  assert.match((await run(false)).reply, /schemaVersion/, "a chat answer may end early");
});

test("OpenRouter: half an app is reported as cut off, half a chat answer still counts", async () => {
  const half = () =>
    Response.json({ choices: [{ finish_reason: "length", message: { content: '{"schema' } }] });
  await assert.rejects(readOpenRouterReply(half(), { complete: true }), {
    message: MIRA_ANSWER_CUT_OFF,
  });
  assert.equal(await readOpenRouterReply(half()), '{"schema');
});

test("a correct draft is taken over exactly as written", () => {
  assert.deepEqual(read(quiz()), validateMarketplaceAuthoredManifest(quiz()));
});

test("small slips in a quiz are put right instead of throwing the idea away", () => {
  const many = Array.from({ length: 14 }, (_, index) => question(index));
  const game = read(
    quiz(
      { schemaVersion: "3", version: "1.0", theme: "ocean" },
      {
        questions: [
          { ...question(1), id: 1, prompt: "Was stimmt:\n3 < 5?", explanation: "x".repeat(400) },
          { question: "Welcher Verein?", options: ["BVB", "S04"], answer: "bvb" },
          { ...question(2), choices: ["A", "a", "B", "C"] },
          { ...question(3), correctIndex: 7 },
          ...many,
        ],
        completionMessage: undefined,
      },
    ),
  ).game!;
  assert.equal(game.questions.length, 12);
  assert.equal(game.questions[0].prompt, "Was stimmt: 3 ‹ 5?");
  assert.equal(game.questions[0].explanation?.length, 180);
  assert.deepEqual(game.questions[1], {
    prompt: "Welcher Verein?",
    choices: ["BVB", "S04"],
    correctIndex: 0,
  });
  // Doubled answers and a solution that does not exist: the question goes, nothing is guessed.
  assert.equal(game.questions[2].prompt, "Frage 0 über Dortmund?");
});

test("a quiz between the blocks, a chatty frame and a stray comma still become the app", () => {
  const { game, ...app } = quiz({ schemaVersion: 3 });
  const manifest = read(
    `<think>Ein Quiz {kurz}</think>\n${JSON.stringify({
      ...app,
      blocks: [{ ...game, type: "quiz-game" }],
    }).replace("]}]}", "],}]}")}\n\nViel Spaß beim Spielen!`,
  );
  assert.equal(manifest.game?.questions.length, 5);
  assert.equal(manifest.blocks.length, 0);
  assert.equal(manifest.icon, "game");
});

test("the other games and tools are repaired inside their own rules", () => {
  const app = (...blocks: object[]) =>
    read({ schemaVersion: 1, name: "Test", description: "Test", icon: "game", blocks });
  const common = { title: "Spiel", instructions: "Los", theme: "neon" };
  const [memory, reflex, connect, first, second] = app(
    { type: "memory-game", ...common, pairs: ["Mond", "Mond", "Mars", "Mars", "Sonne", "Sonne"] },
    { type: "reflex-game", ...common, target: "Stern", seconds: 90, size: 5 },
    { type: "connect-game", ...common, players: ["Rot", "Blau"], rows: 9, columns: 7, target: 4 },
    {
      type: "checklist",
      title: "Packen",
      items: Array.from({ length: 11 }, (_, i) => `Ding ${i}`),
    },
  ).blocks as readonly Record<string, unknown>[];
  assert.deepEqual([memory.pairs, memory.theme], [["Mond", "Mars", "Sonne"], "ocean"]);
  assert.deepEqual([reflex.seconds, reflex.size], [60, 4]);
  assert.equal(connect.rows, 7);
  assert.deepEqual(
    [first, second].map((block) => (block.items as string[]).length),
    [8, 3],
  );
});

test("a maze nobody could finish gets a way, and keeps its walls where it can", () => {
  const drawn = ["#######", "#S#..C#", "###.###", "#C#..G", "#######"];
  assert.throws(() => inspectMazeRows(drawn));
  const rows = tidyMazeRows(drawn) as string[];
  const maze = inspectMazeRows(rows);
  assert.equal(maze.coins.length, 2);
  const walls = (map: readonly string[]) => map.join("").split("#").length - 1;
  assert.ok(walls(drawn) + 1 - walls(rows) <= 3, rows.join("\n"));
  const fine = ["#####", "#S.C#", "#..G#", "#####"];
  assert.deepEqual(tidyMazeRows(fine), fine);
  assert.equal(tidyMazeRows("SG"), "SG");
});

test("tidying never lets anything through that the strict check forbids", () => {
  for (const bad of [
    quiz({ screens: [] }),
    quiz({ permissions: ["all"] }),
    quiz({ icon: "https://invalid.test/logo.svg" }),
    quiz({ schemaVersion: 9 }),
    quiz({ blocks: [{ type: "html", text: "<b>x</b>" }] }),
    quiz({ description: "<img src=x onerror=alert(1)>" }),
    quiz({ description: "javascript:alert(1)" }),
    quiz({}, { executable: "alert(1)" }),
    quiz({}, { type: "script" }),
    quiz({}, { questions: [question(1), question(2)] }),
    {
      schemaVersion: 1,
      name: "Bank",
      description: "Zahlt",
      icon: "hub",
      blocks: [{ type: "action", label: "Zahlen", actionId: "tool:pay" }],
    },
  ])
    assert.throws(() => read(bad), JSON.stringify(bad).slice(0, 90));
  // An invented button next to a real game simply disappears.
  const extra = [{ type: "action", label: "Zahlen", actionId: "tool:pay" }];
  assert.deepEqual(read(quiz({ blocks: extra })).blocks, []);
});

test("an idea may contain line breaks, links and signs", () => {
  const goal =
    "Ein Quiz über Dortmund\n\n- 8 Fragen\n- wie https://example.org/quiz\n- Alter < 12, Data: egal";
  const content = buildMarketplaceMiraRequest(buildPlaygroundRequest("Spiel", goal), google).data
    .messages[0].content;
  assert.match(content, /Ein Quiz über Dortmund - 8 Fragen - wie example\.org\/quiz - Alter/);
  assert.doesNotMatch(content, /https?:|[<>]|data\s*:/i);
  for (const idea of [...PLAYGROUND_IDEAS.App, ...PLAYGROUND_IDEAS.Spiel])
    assert.ok(buildMarketplaceMiraRequest(idea.goal, google).data.messages[0].content);
});

test("someone whose app could not be built learns why", async () => {
  const problem = await generateMarketplaceManifestDraft("Ein Quiz", google, async () => ({
    reply: "Dazu fällt mir nichts ein.",
    provider: "google",
    model: "test",
    task: "general",
  })).catch((error: unknown) => error);
  assert.ok(problem instanceof MiraDraftUnusable);
  const cases: [unknown, RegExp][] = [
    [problem, /keinen brauchbaren Entwurf/],
    [new Error(MIRA_ANSWER_CUT_OFF), /mittendrin abgebrochen/],
    [new Error("Das Google-Gemini-Anfragelimit oder Kontingent ist erreicht."), /Kontingent/],
    [new Error("Unauthorized: Invalid token"), /neu an/],
    [new TypeError("Failed to fetch"), /nicht erreichbar/],
  ];
  for (const [error, expected] of cases) {
    const message = describeMiraBuildFailure(error);
    assert.match(message, expected);
    assert.match(message, /Es wurde nichts veröffentlicht\.$/);
    assert.equal(message.match(/bleibt erhalten/g)?.length, 1);
    assert.doesNotMatch(message, /JSON|Manifest|draft/i);
  }
});
