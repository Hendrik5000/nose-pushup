/** Mira's normal models for work that takes several steps: Alo Code and her agent. */
import { getProviderVaultStatus, setProviderVaultStatus } from "@/lib/ai-provider-memory";
import {
  isProviderReady,
  loadProviders,
  MODEL_FACTS,
  toPayload,
  type ProviderConfig,
} from "@/lib/ai-providers";
import { pause, type ChatMessage, type Completion } from "@/lib/alo-code/omniroute";
import type { MiraWorkReply } from "@/lib/mira-model.functions";
import type { MiraWorkModel, MiraWorkPurpose } from "@/lib/mira-model-request";

export type MiraModelChoice = {
  id: string;
  model: MiraWorkModel;
  name: string;
  /** May cost money with the person's own provider, so every task asks first. */
  paid: boolean;
  /** Requests left today when everyone uses the same access. */
  sharedRemaining?: number;
  provider: ProviderConfig;
};

/** Everyone shares one small daily amount there, so a single task may not use it up. */
export const MAX_SHARED_STEPS = 10;
const MAX_TRIES = 4;

/** Enabled personal Gemini first; the free route remains available explicitly. */
export function miraModelChoices(userId: string): MiraModelChoice[] {
  const providers = loadProviders(userId);
  const choices: MiraModelChoice[] = [];
  const google = providers.find(({ id }) => id === "google");
  if (google && isProviderReady(google))
    for (const model of google.model === "gemini-3.1-flash-lite"
      ? (["gemini-3.1-flash-lite", "gemini-4-hydrogen"] as const)
      : (["gemini-4-hydrogen", "gemini-3.1-flash-lite"] as const))
      choices.push({
        id: model,
        model,
        name: MODEL_FACTS[model].name,
        paid: true,
        provider: { ...google, model },
      });
  const free = providers.find(({ id }) => id === "openrouter");
  if (free && isProviderReady(free))
    choices.push({
      id: "openrouter/free",
      model: "openrouter/free",
      name: MODEL_FACTS["openrouter/free"].name,
      paid: false,
      provider: { ...free, model: "openrouter/free" },
    });
  else if (free?.sharedAvailable && free.accountOwner && (free.sharedRemaining ?? 0) > 0)
    choices.push({
      id: "shared",
      model: "openrouter/free",
      name: "OpenRouter Free (gemeinsamer Zugang)",
      paid: false,
      sharedRemaining: free.sharedRemaining,
      provider: {
        ...free,
        apiKey: "",
        accountStored: false,
        useSharedFree: true,
        model: "openrouter/free",
      },
    });
  return choices;
}

export const allowedSteps = (choice: MiraModelChoice | undefined, wanted: number): number =>
  choice?.sharedRemaining === undefined
    ? wanted
    : Math.min(wanted, MAX_SHARED_STEPS, choice.sharedRemaining);

type Send = (input: {
  data: {
    purpose: MiraWorkPurpose;
    model: MiraWorkModel;
    conversation: string;
    provider: ReturnType<typeof toPayload>;
  };
  signal: AbortSignal;
}) => Promise<MiraWorkReply>;

const sendToAlo: Send = async (input) => {
  const { askMiraWorkModel } = await import("@/lib/mira-model.functions");
  return askMiraWorkModel(input);
};

/** One step. Only Alo's own limit is waited for. What a provider answers is final. */
export async function askMiraModel(
  {
    userId,
    purpose,
    choice,
    messages,
    signal,
    onWait = () => {},
  }: {
    userId: string;
    purpose: MiraWorkPurpose;
    choice: MiraModelChoice;
    messages: ChatMessage[];
    signal: AbortSignal;
    onWait?: (seconds: number) => void;
  },
  { send = sendToAlo, wait = pause }: { send?: Send; wait?: typeof pause } = {},
): Promise<Completion> {
  for (let attempt = 1; ; attempt++) {
    const reply = await send({
      data: {
        purpose,
        model: choice.model,
        conversation: JSON.stringify(messages),
        provider: toPayload(choice.provider),
      },
      signal,
    });
    signal.throwIfAborted();
    if (reply.state === "answer") {
      const status = getProviderVaultStatus(userId);
      if (reply.sharedRemaining !== undefined && status?.shared.available)
        setProviderVaultStatus(userId, {
          ...status,
          shared: {
            ...status.shared,
            remaining: Math.min(status.shared.remaining, reply.sharedRemaining),
          },
        });
      return JSON.parse(reply.completion) as Completion;
    }
    if (attempt >= MAX_TRIES) throw new Error(reply.message);
    onWait(reply.seconds);
    await wait(reply.seconds * 1000, signal);
  }
}
