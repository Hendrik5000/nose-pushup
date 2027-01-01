import assert from "node:assert/strict";
import test from "node:test";
import { TOOLS } from "../src/lib/alo-code/agent.ts";
import type { ChatMessage, ToolCall } from "../src/lib/alo-code/omniroute.ts";
import type { ProviderConfig } from "../src/lib/ai-providers.ts";
import {
  MIRA_ACTION_SCHEMA_VERSION,
  validateMiraActionCard,
  type MiraActionCard,
} from "../src/lib/mira-action-cards.ts";
import { ACTION_FORMS, AGENT_TOOLS, agentPrompt } from "../src/lib/mira-agent/definitions.ts";
import { isDue } from "../src/lib/mira-agent/saved.ts";
import { getAloOwner, setAloOwner } from "../src/lib/alo-store.ts";
import { beginMiraComputer } from "../src/lib/mira-computer/session.ts";
import {
  addressesIn,
  createAgentToolRunGuard,
  runAgentTool,
  type AgentDesk,
} from "../src/lib/mira-agent/tools.ts";
import { allowedSteps, askMiraModel, type MiraModelChoice } from "../src/lib/mira-model.ts";
import { requestMiraModel } from "../src/lib/mira-model.server.ts";
import { MAX_CONVERSATION_CHARS, readMiraWorkRequest } from "../src/lib/mira-model-request.ts";

const { signal } = new AbortController();
const talk: ChatMessage[] = [
  { role: "system", content: "Regeln" },
  { role: "user", content: "Plane meine Woche" },
];
const request = (change: Record<string, unknown> = {}) => ({
  purpose: "agent",
  model: "gemini-4-hydrogen",
  conversation: JSON.stringify(talk),
  provider: { id: "google", apiKey: "test-key" },
  ...change,
});

test("the server takes only fixed models, one key and a well-formed conversation", () => {
  assert.deepEqual(readMiraWorkRequest(request()).messages, talk);
  const bad: Array<[Record<string, unknown>, RegExp]> = [
    [{ purpose: "anything" }, /Unbekannter Auftrag/],
    [{ model: "auto" }, /nicht freigeschaltet/],
    [{ model: "toString" }, /nicht freigeschaltet/],
    [{ model: "openrouter/free" }, /passen nicht zusammen/],
    [{ provider: { id: "google" } }, /eindeutiger Zugang/],
    [{ provider: { id: "google", apiKey: "k", useSavedKey: true } }, /eindeutiger Zugang/],
    [{ provider: { id: "google", useSharedKey: true } }, /Nur OpenRouter Free/],
    [{ conversation: "kaputt" }, /ungültig/],
    [{ conversation: JSON.stringify([...talk].reverse()) }, /ungültig/],
    [{ conversation: JSON.stringify([...talk, talk[0]]) }, /ungültig/],
    [{ conversation: " ".repeat(MAX_CONVERSATION_CHARS.agent + 1) }, /zu lang/],
  ];
  for (const [change, message] of bad)
    assert.throws(() => readMiraWorkRequest(request(change)), message, JSON.stringify(change));
});

test("nothing but known fields reaches a provider", () => {
  const messages = [
    { ...talk[0], cache: 1 },
    talk[1],
    {
      role: "assistant",
      content: null,
      reasoning: "intern",
      tool_calls: [{ id: "a", function: { name: "x", arguments: "{}" }, extra: true }],
    },
  ];
  const read = readMiraWorkRequest(request({ conversation: JSON.stringify(messages) }));
  assert.deepEqual(read.messages, [
    ...talk,
    {
      role: "assistant",
      content: null,
      tool_calls: [{ id: "a", type: "function", function: { name: "x", arguments: "{}" } }],
    },
  ]);
});

const call = (name: string, args: unknown = {}, extra?: unknown): ToolCall => ({
  id: name,
  type: "function",
  function: { name, arguments: JSON.stringify(args) },
  ...(extra ? { extra_content: extra } : {}),
});
type Sent = {
  tools: Array<{ function: { parameters: Record<string, unknown> } }>;
  messages: Array<{ tool_calls?: ToolCall[] }>;
};
async function send(model: "gemini-4-hydrogen" | "openrouter/free", respond: () => Response) {
  let sent: { url: string; body: Sent } | undefined;
  const messages: ChatMessage[] = [
    ...talk,
    {
      role: "assistant",
      content: null,
      tool_calls: [call("a", {}, { google: { thought_signature: "echt" } }), call("b")],
    },
    { role: "assistant", content: null, tool_calls: [call("c"), call("d")] },
  ];
  const completion = await requestMiraModel(
    { model, apiKey: "test-key", messages, tools: AGENT_TOOLS },
    async (url, init) => {
      sent = { url: String(url), body: JSON.parse(String(init?.body)) as Sent };
      return respond();
    },
  );
  assert.ok(sent);
  return { completion, ...sent };
}
const answer = () =>
  Response.json({ choices: [{ message: { content: "Fertig" }, finish_reason: "stop" }] });

test("Gemini gets its signatures back and only the schema it knows", async () => {
  const { completion, url, body } = await send("gemini-4-hydrogen", answer);
  assert.equal(completion.message.content, "Fertig");
  assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
  assert.ok(body.tools.every((tool) => !("additionalProperties" in tool.function.parameters)));
  const signatures = body.messages.map((message) =>
    message.tool_calls?.map(({ extra_content }) => JSON.stringify(extra_content ?? null)),
  );
  assert.match(String(signatures[2]?.[0]), /echt/);
  assert.equal(signatures[2]?.[1], "null");
  assert.match(String(signatures[3]?.[0]), /skip_thought_signature_validator/);
  assert.equal(signatures[3]?.[1], "null");
});

test("OpenRouter gets no signature of Google", async () => {
  const { url, body } = await send("openrouter/free", answer);
  assert.match(url, /^https:\/\/openrouter\.ai\//);
  assert.doesNotMatch(JSON.stringify(body.messages), /extra_content/);
});

test("a refused request ends the task and is never repeated by itself", async () => {
  for (const model of ["gemini-4-hydrogen", "openrouter/free"] as const)
    for (const status of [400, 429, 503]) {
      let asked = 0;
      await assert.rejects(
        send(model, () => {
          asked++;
          return new Response("geheim", { status, headers: { "retry-after": "1" } });
        }),
        (error) => error instanceof Error && !error.message.includes("geheim"),
      );
      assert.equal(asked, 1);
    }
});

const choice = (change: Partial<MiraModelChoice> = {}): MiraModelChoice => ({
  id: "x",
  model: "openrouter/free",
  name: "Test",
  paid: false,
  provider: { id: "openrouter", apiKey: "k", model: "openrouter/free" } as ProviderConfig,
  ...change,
});

test("the shared access is held to a few requests", () => {
  assert.equal(allowedSteps(choice(), 50), 50);
  assert.equal(allowedSteps(choice({ sharedRemaining: 40 }), 50), 10);
  assert.equal(allowedSteps(choice({ sharedRemaining: 3 }), 50), 3);
});

test("Alo's own limit is waited for and the person sees how long that takes", async () => {
  const waits: number[] = [];
  let asked = 0;
  const run = (busy: number) => {
    asked = 0;
    return askMiraModel(
      {
        userId: "u",
        purpose: "agent",
        choice: choice(),
        messages: talk,
        signal,
        onWait: (seconds) => waits.push(seconds),
      },
      {
        wait: async () => {},
        send: async () =>
          asked++ < busy
            ? { state: "busy", message: "Gerade viel los.", seconds: 5 }
            : {
                state: "answer",
                completion: JSON.stringify({
                  message: { role: "assistant", content: "Da" },
                  tokens: 1,
                  cutOff: false,
                }),
              },
      },
    );
  };
  assert.equal((await run(2)).message.content, "Da");
  assert.deepEqual(waits, [5, 5]);
  await assert.rejects(run(99), /Gerade viel los/);
  assert.equal(asked, 4);
});

function desk(change: Partial<AgentDesk> = {}) {
  const seen = { plans: 0, steps: [] as string[], cards: [] as MiraActionCard[], code: "" };
  const made: AgentDesk = {
    userId: "u",
    access: { web: true, data: false },
    known: new Set(),
    onPlan: () => void seen.plans++,
    onStep: (_kind, text) => void seen.steps.push(text),
    onSource: () => {},
    proposals: () => seen.cards,
    onProposal: (card) => void seen.cards.push(card),
    onCodeTask: (task) => void (seen.code = task),
    ...change,
  };
  return { made, seen };
}
const reach = {
  search: async () => [{ title: "Lauf", url: "https://lauf.test/plan", snippet: "Kurz" }],
  read: async (url: string) => `Inhalt von ${url}`,
  health: async () => "Gesundheit",
};

test("only addresses the person or a search named can be opened", async () => {
  const { made } = desk();
  const read = (url: string) => runAgentTool(call("read_page", { url }), made, signal, reach);
  await assert.rejects(read("https://lauf.test/plan"), /Nur Adressen/);
  await runAgentTool(call("search_web", { query: "Laufplan" }), made, signal, reach);
  assert.match((await read("https://lauf.test/plan")).output, /Inhalt von/);
  // Something read cannot send data out by adding it to a known address.
  await assert.rejects(read("https://lauf.test/plan?geheim=1"), /Nur Adressen/);
  await assert.rejects(read("javascript:alert(1)"), /Nur Adressen/);
  assert.deepEqual(addressesIn("Lies https://a.test/x, und (http://b.test)."), [
    "https://a.test/x",
    "http://b.test/",
  ]);
});

test("what was not allowed for a task stays closed", async () => {
  const { made } = desk({ access: { web: false, data: false } });
  for (const [name, args] of [
    ["search_web", { query: "x" }],
    ["read_page", { url: "https://a.test" }],
    ["look_at_alo", { area: "tasks" }],
  ] as const)
    await assert.rejects(runAgentTool(call(name, args), made, signal, reach), /nicht freigegeben/);
});

test("proposals are checked cards, never doubled and never saved by the agent", async () => {
  const { made, seen } = desk();
  const propose = (action: unknown) =>
    runAgentTool(call("propose_action", { action }), made, signal, reach);
  for (const form of ACTION_FORMS)
    assert.match((await propose(form)).output, /Noch nicht gespeichert/, form);
  assert.equal(seen.cards.length, ACTION_FORMS.length);
  assert.match((await propose(ACTION_FORMS[0])).output, /schon bereit/);
  await assert.rejects(propose('{"type":"deleteEverything"}'), /gibt es nicht/);
  await assert.rejects(propose("{"), /JSON/);
  for (const form of ACTION_FORMS)
    assert.ok(
      validateMiraActionCard({ ...JSON.parse(form), schemaVersion: MIRA_ACTION_SCHEMA_VERSION }),
    );
});

test("the agent can discover and prepare every public tool without reading personal data", async () => {
  const { made, seen } = desk({ access: { web: false, data: false } });
  const result = await runAgentTool(call("list_alo_tools"), made, signal, reach);
  assert.equal(result.output.split("\n").length, 42);
  assert.match(result.output, /pdf: PDF-Studio/);
  assert.doesNotMatch(result.output, /Dart-Duell/);
  await runAgentTool(
    call("propose_action", { action: { type: "openTool", tool: "pdf" } }),
    made,
    signal,
    reach,
  );
  assert.deepEqual(seen.cards, [{ type: "openTool", schemaVersion: 1, tool: "pdf" }]);
  await assert.rejects(
    runAgentTool(
      call("propose_action", { action: { type: "openTool", tool: "darts" } }),
      made,
      signal,
      reach,
    ),
    /gibt es nicht/,
  );
});

test("the plan is limited and every described tool exists", async () => {
  const { made, seen } = desk({ access: { web: true, data: true } });
  await runAgentTool(call("update_plan", { steps: ["a", "b"], finished: 9 }), made, signal, reach);
  assert.equal(seen.plans, 1);
  for (const { function: described } of AGENT_TOOLS)
    await assert.doesNotReject(
      runAgentTool(call(described.name), made, signal, reach).catch((error: Error) =>
        assert.doesNotMatch(error.message, /Unbekanntes Werkzeug/),
      ),
    );
  assert.equal(
    new Set([...AGENT_TOOLS, ...TOOLS].map((tool) => tool.function.name)).size,
    10 + TOOLS.length,
  );
});

test("the instructions name what is open for this task", () => {
  const now = new Date(2026, 11, 29, 12);
  assert.match(agentPrompt({ web: false, data: false }, now), /Internet ist .* nicht freigegeben/);
  assert.match(agentPrompt({ web: true, data: true }, now), /Dienstag, 29\. Dezember 2026/);
});

test("a kept task is due once a day or once a week", () => {
  const task = { id: "a", task: "x", rhythm: "week", lastDay: "2026-12-22" } as const;
  assert.equal(isDue(task, "2026-12-28"), false);
  assert.equal(isDue(task, "2026-12-29"), true);
  assert.equal(isDue({ ...task, rhythm: "day", lastDay: "2026-12-29" }, "2026-12-29"), false);
  assert.equal(isDue({ ...task, rhythm: "day" }, "2026-12-29"), true);
  assert.equal(isDue({ ...task, rhythm: "never" }, "2026-12-29"), false);
});

test("real local tool wrappers reject undocumented arguments and malformed JSON safely", async () => {
  const { made } = desk();
  const run = (name: string, args: unknown) => runAgentTool(call(name, args), made, signal, reach);
  assert.match((await run("calculate_with_alo", { input: "Berechne 17 * 24" })).output, /408/);
  assert.match(
    (
      await run("use_alo_tool", {
        operation: "plates",
        parameters: '{"target":100,"bar":20}',
      })
    ).output,
    /25 \+ 15 kg/,
  );
  await assert.rejects(run("calculate_with_alo", { input: "1+1", userId: "other" }), /argumente/i);
  await assert.rejects(
    run("use_alo_tool", {
      operation: "calculate",
      parameters: '{"expression":"1+1"}',
      owner: "other",
    }),
    /Ungültige Werkzeugdaten/,
  );
  await assert.rejects(
    run("use_alo_tool", { operation: "calculate", parameters: "private-fragment" }),
    (error: Error) =>
      error.message === "Werkzeugdaten sind kein gültiges JSON." &&
      !error.message.includes("private-fragment"),
  );
});

test("research can precede a task computer, but no subsequent network tools are permitted", () => {
  const check = createAgentToolRunGuard();
  for (const name of [
    "search_web",
    "read_page",
    "mira_browser",
    "computer",
    "computer",
    "use_alo_tool",
  ])
    assert.doesNotThrow(() => check(name, signal), name);
  for (const name of ["search_web", "read_page", "mira_browser"])
    assert.throws(() => check(name, signal), /Internet .* gesperrt/, name);
  assert.doesNotThrow(() => createAgentToolRunGuard()("search_web", signal));
  const stop = new AbortController();
  stop.abort();
  assert.throws(() => check("computer", stop.signal));
});

test("agent tool cannot reuse a computer lease after account switch, even A to B to A", async () => {
  const previous = getAloOwner();
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
  try {
    setAloOwner("synthetic-a");
    const lease = beginMiraComputer("synthetic-a", 1);
    const { made } = desk({ userId: "synthetic-a", computer: lease });
    const run = (args: unknown) => runAgentTool(call("computer", args), made, signal, reach);
    await run({ operation: "write", path: "note.txt", text: "synthetic A" });
    assert.match((await run({ operation: "read", path: "note.txt" })).output, /synthetic A/);
    setAloOwner("synthetic-b");
    await assert.rejects(run({ operation: "read", path: "note.txt" }), /nicht mehr verfügbar/);
    setAloOwner("synthetic-a");
    const fresh = beginMiraComputer("synthetic-a", 2);
    await assert.rejects(run({ operation: "pwd" }), /nicht mehr verfügbar/);
    assert.deepEqual(JSON.parse(fresh.run({ operation: "list" }).output), []);
    lease.revoke();
    assert.equal(fresh.run({ operation: "pwd" }).output, "/workspace");
    fresh.revoke();
  } finally {
    setAloOwner(previous, true);
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
