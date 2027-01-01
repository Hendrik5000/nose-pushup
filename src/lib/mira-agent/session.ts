import { getAloOwner, getAloOwnerEpoch, getMiraGrants, subscribeAloOwner } from "@/lib/alo-store";
import { runSteps } from "@/lib/alo-code/loop";
import { beginMiraComputer, type MiraComputerLease } from "@/lib/mira-computer/session";
import type { ChatMessage } from "@/lib/alo-code/omniroute";
import type { MiraActionCard } from "@/lib/mira-action-cards";
import { miraMemorySystemBlock } from "@/lib/mira-memory";
import { MiraBrowserWorkspace, type MiraBrowserSnapshot } from "./browser-workspace";
import { MIRA_BROWSER_PROMPT } from "./browser-tool-definition";
import { setModeWorking } from "@/lib/mira-modes";
import { allowedSteps, askMiraModel, miraModelChoices } from "@/lib/mira-model";
import {
  agentPrompt,
  agentTaskHistory,
  type AgentAccess,
  type AgentHistoryScope,
} from "./definitions";
import {
  addressesIn,
  createAgentToolRunGuard,
  runAgentTool,
  type AgentPlan,
  type AgentSource,
  type AgentStepKind,
} from "./tools";

export const AGENT_STEP_LIMITS = [8, 16, 30] as const;
/** What somebody chose, or the middle one. */
export const agentSteps = (chosen: number | null): number =>
  AGENT_STEP_LIMITS.find((limit) => limit === chosen) ?? 16;

export type AgentStep = { id: number; kind: AgentStepKind | "failed" | "note"; text: string };
/** One task with everything that came out of it. */
export type AgentTurn = {
  id: number;
  task: string;
  plan: AgentPlan | null;
  steps: AgentStep[];
  sources: AgentSource[];
  proposals: MiraActionCard[];
  codeTask: string;
  browser?: MiraBrowserSnapshot;
  report: string;
  requests: number;
  /** The most requests this task may use. */
  limit: number;
  startedAt: number;
  endedAt: number;
  error: string;
};
export type AgentState = { running: boolean; turns: AgentTurn[] };
export type AgentSetup = {
  choiceId: string;
  /** Consent to possible costs. It counts for exactly this task. */
  paid: boolean;
  maxSteps: number;
  access: AgentAccess;
};

const EMPTY: AgentState = { running: false, turns: [] };

/**
 * One agent per tab. It lives outside its page, so it keeps working while the person looks at
 * something else in Alo. Closing the tab, signing out or switching accounts ends it.
 */
class MiraAgentSession {
  private state = EMPTY;
  private messages: ChatMessage[] = [];
  private known = new Set<string>();
  private historyScope: AgentHistoryScope | null = null;
  private aborter: AbortController | null = null;
  private computer: MiraComputerLease | null = null;
  private owner: string | null = null;
  private ownerEpoch = -1;
  private nextId = 1;
  private readonly listeners = new Set<() => void>();

  constructor() {
    subscribeAloOwner(() => {
      if (this.owner && (getAloOwner() !== this.owner || getAloOwnerEpoch() !== this.ownerEpoch))
        this.end();
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getState = () => this.state;

  private set(state: AgentState) {
    this.state = state;
    setModeWorking("agent", state.running);
    for (const listener of this.listeners) listener();
  }

  private change(id: number, change: (turn: AgentTurn) => Partial<AgentTurn>) {
    this.set({
      ...this.state,
      turns: this.state.turns.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)),
    });
  }

  /** Forgets the task, everything that was read and all proposals nobody confirmed. */
  end = () => {
    this.aborter?.abort();
    this.aborter = null;
    this.computer?.revoke();
    this.computer = null;
    this.owner = null;
    this.ownerEpoch = -1;
    this.messages = [];
    this.known = new Set();
    this.historyScope = null;
    this.set(EMPTY);
  };

  stop = () => {
    this.aborter?.abort();
    this.computer?.seal();
  };

  /** True when the task ended by itself, with or without a result. */
  async run(userId: string, task: string, setup: AgentSetup): Promise<boolean> {
    const wanted = task.trim();
    if (!wanted || this.state.running || !userId || getAloOwner() !== userId) return false;
    const choice = miraModelChoices(userId).find(({ id }) => id === setup.choiceId);
    if (!choice || (choice.paid && !setup.paid)) return false;
    if (!AGENT_STEP_LIMITS.some((limit) => limit === setup.maxSteps)) return false;
    if (this.owner !== userId) this.end();
    this.owner = userId;
    this.ownerEpoch = getAloOwnerEpoch();

    const aborter = new AbortController();
    this.aborter = aborter;
    const { signal } = aborter;
    const { access } = setup;
    const id = this.nextId++;
    const maxSteps = allowedSteps(choice, setup.maxSteps);
    const scope = {
      ...access,
      choiceId: choice.id,
      training: access.data && getMiraGrants(userId).training,
    };
    const history = agentTaskHistory(
      { scope: this.historyScope, messages: this.messages, known: this.known },
      scope,
      wanted,
    );
    this.historyScope = scope;
    const known = history.known;
    this.known = known;
    for (const address of addressesIn(wanted)) known.add(address);
    // Fresh every time: the hour and what is allowed may have changed since the last task.
    const memory = access.data ? (miraMemorySystemBlock(userId) ?? "") : "";
    this.messages = [
      {
        role: "system",
        content:
          agentPrompt(access, new Date(), memory) + (access.web ? `\n${MIRA_BROWSER_PROMPT}` : ""),
      },
      ...history.messages,
      { role: "user", content: wanted },
    ];
    const { messages } = this;
    this.set({
      running: true,
      turns: [
        ...this.state.turns,
        {
          id,
          task: wanted,
          plan: null,
          steps: [],
          sources: [],
          proposals: [],
          codeTask: "",
          report: "",
          requests: 0,
          limit: maxSteps,
          startedAt: Date.now(),
          endedAt: 0,
          error: "",
        },
      ],
    });
    // After `end()` nothing may be written any more, not even by an answer that comes late.
    const epoch = this.ownerEpoch;
    const active = () =>
      this.aborter === aborter &&
      !signal.aborted &&
      getAloOwner() === userId &&
      getAloOwnerEpoch() === epoch;
    const change = (next: (turn: AgentTurn) => Partial<AgentTurn>) => {
      if (active()) this.change(id, next);
    };
    const step = (kind: AgentStep["kind"], text: string) =>
      change(({ steps }) => ({ steps: [...steps, { id: this.nextId++, kind, text }] }));

    const browser = new MiraBrowserWorkspace({
      userId,
      web: access.web,
      known,
      active,
      onChange: (snapshot) => change(() => ({ browser: snapshot })),
      onStep: (label) => step("read", label),
      onSource: (source) =>
        change(({ sources }) =>
          sources.some(({ url }) => url === source.url) ? {} : { sources: [...sources, source] },
        ),
    });

    let computer: MiraComputerLease | null = null;
    try {
      computer = beginMiraComputer(userId, id);
      this.computer = computer;
      const checkTool = createAgentToolRunGuard();
      const end = await runSteps({
        messages,
        maxSteps,
        signal,
        ask: (conversation, abort) => {
          change(({ requests }) => ({ requests: requests + 1 }));
          return askMiraModel({
            userId,
            purpose: "agent",
            choice,
            messages: conversation,
            signal: abort,
            onWait: (seconds) => step("note", `Kurze Pause, es geht in ${seconds} s weiter.`),
          });
        },
        runTool: (call, abort) => {
          checkTool(call.function.name, abort);
          if (!active()) throw new Error("Arbeitsauftrag ist beendet.");
          return call.function.name === "mira_browser"
            ? browser.run(call, abort)
            : runAgentTool(
                call,
                {
                  userId,
                  access,
                  known,
                  computer: computer ?? undefined,
                  onPlan: (plan) => change(() => ({ plan })),
                  onStep: step,
                  onSource: (source) =>
                    change(({ sources }) =>
                      sources.some(({ url }) => url === source.url)
                        ? {}
                        : { sources: [...sources, source] },
                    ),
                  proposals: () => this.state.turns.find((turn) => turn.id === id)?.proposals ?? [],
                  onProposal: (card) =>
                    change(({ proposals }) => ({ proposals: [...proposals, card] })),
                  onCodeTask: (codeTask) => change(() => ({ codeTask })),
                },
                abort,
              );
        },
        onStep: (label, failed) => {
          // The person need not know what the tools are called.
          if (failed) step("failed", label.replace(/^[a-z_]+: /, ""));
        },
        onText: (text, last) => {
          if (last) change(() => ({ report: text }));
          else step("note", text);
        },
        onTokens: () => {},
      });
      if (end === "limit")
        step(
          "note",
          `Nach ${maxSteps} Anfragen angehalten. Schreib „mach weiter“, um fortzusetzen.`,
        );
      return active();
    } catch (error) {
      if (this.aborter !== aborter) return false;
      const text =
        error instanceof Error && error.message ? error.message : "Das hat nicht geklappt.";
      this.change(id, ({ steps }) =>
        signal.aborted
          ? { steps: [...steps, { id: this.nextId++, kind: "note", text: "Angehalten." }] }
          : { error: text },
      );
      return !signal.aborted;
    } finally {
      computer?.seal();
      if (this.aborter === aborter) {
        this.aborter = null;
        this.change(id, () => ({ endedAt: Date.now() }));
        this.set({ ...this.state, running: false });
      }
    }
  }
}

export const miraAgentSession = new MiraAgentSession();
