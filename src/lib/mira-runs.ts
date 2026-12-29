import { getAloOwner, getAloOwnerEpoch, listAlo, putAlo, removeAlo } from "./alo-store";
import { trimMiraChat } from "./mira-context-window";
import { createMiraChatTitle } from "../apps/mira/mira-chat-title";
import { isTemporaryMiraChat } from "./mira-temporary-chat";
import { loadSessions, saveSessions, type AiSession } from "./super-ai-tools";

export { isTemporaryMiraChat, temporaryMiraChatId } from "./mira-temporary-chat";

type Message = AiSession["messages"][number];

/** One question that is being answered. It outlives the page, not the account. */
export type MiraRun = {
  readonly sessionId: string;
  readonly history: Message[];
  readonly question: Message;
  /** The chat as it stood, including an answer that is being replaced. */
  readonly before: Message[];
  readonly signal: AbortSignal;
};
export type MiraRunResult = { answer: Message } | { problem: string };
/** True when the page is showing this chat. */
type Listener = (run: MiraRun, result: MiraRunResult) => boolean;

const running = new Map<string, MiraRun & { controller: AbortController; epoch: number }>();
const listeners = new Set<Listener>();
const keyOf = (sessionId: string) => `${getAloOwner() ?? "guest"}:${sessionId}`;

export function findMiraRun(sessionId: string): MiraRun | null {
  const run = running.get(keyOf(sessionId));
  return run && run.epoch === getAloOwnerEpoch() ? run : null;
}

/** The question is saved before the answer is there, so neither a reload nor a change of page loses it. */
export function startMiraRun(
  sessionId: string,
  history: Message[],
  question: Message,
  before = history,
): MiraRun {
  stopMiraRun(sessionId);
  const controller = new AbortController();
  const run = {
    sessionId,
    history,
    question,
    before,
    signal: controller.signal,
    controller,
    epoch: getAloOwnerEpoch(),
  };
  running.set(keyOf(sessionId), run);
  try {
    saveMiraChat(sessionId, [...history, question]);
  } catch {
    // A full device must not keep Mira from answering; the page reports it with the answer.
  }
  return run;
}

/** False once the person stopped it, asked again in the same chat or changed the account. */
export function isMiraRunWanted(run: MiraRun): boolean {
  return !run.signal.aborted && findMiraRun(run.sessionId) === run;
}

/** The page that asked shows the result itself. */
export function endMiraRun(run: MiraRun) {
  if (findMiraRun(run.sessionId) === run) running.delete(keyOf(run.sessionId));
}

/** Leaving a temporary chat ends it: its answer would have nowhere to go. */
export function stopTemporaryMiraChat(sessionId: string) {
  if (isTemporaryMiraChat(sessionId)) stopMiraRun(sessionId);
}

/** Nobody is looking at this chat: save the answer there and tell whoever opens it. */
export function finishMiraRun(run: MiraRun, result: MiraRunResult): "shown" | "waiting" | null {
  if (!isMiraRunWanted(run)) return null;
  endMiraRun(run);
  if ("answer" in result) {
    try {
      saveMiraChat(run.sessionId, [...run.history, run.question, result.answer]);
    } catch {
      result = {
        problem: "Miras Antwort konnte nicht gespeichert werden. Gerätespeicher prüfen.",
      };
    }
  }
  return [...listeners].map((listener) => listener(run, result)).includes(true)
    ? "shown"
    : "waiting";
}

export function stopMiraRun(sessionId: string): MiraRun | null {
  const run = running.get(keyOf(sessionId));
  if (!run) return null;
  running.delete(keyOf(sessionId));
  run.controller.abort();
  return run;
}

/** The chat whose answer is still on its way, for someone who comes back to Mira. */
export function openMiraRun(): string | null {
  const own = [...running.values()].filter((run) => findMiraRun(run.sessionId) === run);
  return own.at(-1)?.sessionId ?? null;
}

export function subscribeMiraRuns(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Writes this one chat only; the others stay untouched. False when nothing changed. */
export function saveMiraChat(sessionId: string, messages: readonly Message[]): boolean {
  if (isTemporaryMiraChat(sessionId)) return false;
  const sessions = loadSessions();
  const old = sessions.find((session) => session.id === sessionId);
  const kept = trimMiraChat(messages);
  if (old && JSON.stringify(old.messages) === JSON.stringify(kept)) return false;
  const title =
    old?.messages.length && old.title
      ? old.title
      : createMiraChatTitle(messages.find((message) => message.role === "user")?.content ?? "");
  const session: AiSession = {
    id: sessionId,
    title,
    updatedAt: new Date().toISOString(),
    messages: kept,
  };
  if (getAloOwner())
    putAlo("mira", session as unknown as Record<string, unknown>, `mira:${sessionId}`);
  else saveSessions([session, ...sessions.filter((other) => other.id !== sessionId)]);
  return true;
}

/** The question went back into the field, so it must not stay in the chat as well. */
export function takeBackMiraQuestion(run: MiraRun) {
  if (run.before.length) saveMiraChat(run.sessionId, run.before);
  else if (!getAloOwner())
    saveSessions(loadSessions().filter((session) => session.id !== run.sessionId));
  else if (listAlo("mira").some((row) => row.id === `mira:${run.sessionId}`))
    removeAlo(`mira:${run.sessionId}`);
}
