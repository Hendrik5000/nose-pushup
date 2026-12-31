import type { ChatMessage, Completion, ToolCall } from "./omniroute";

export type AgentEnd = "done" | "limit";

const MAX_TOOL_OUTPUT = 30_000;
/** Beyond this many characters old file contents are dropped from the conversation. */
const MAX_CONVERSATION = 240_000;
const KEEP_RECENT = 8;
const DROPPED = "[Ältere Ausgabe entfernt. Bei Bedarf erneut lesen.]";

const limitOutput = (output: string) =>
  output.length > MAX_TOOL_OUTPUT
    ? `${output.slice(0, MAX_TOOL_OUTPUT)}\n[gekürzt – enger eingrenzen]`
    : output;

/** Drops the oldest tool outputs, never the task, the answers or the most recent exchange. */
export function shortenConversation(messages: ChatMessage[]): ChatMessage[] {
  const size = (message: ChatMessage) => JSON.stringify(message).length;
  let total = messages.reduce((sum, message) => sum + size(message), 0);
  let shortened = false;
  const kept = messages.map((message, index) => {
    if (
      total <= MAX_CONVERSATION ||
      message.role !== "tool" ||
      index >= messages.length - KEEP_RECENT ||
      message.content.length <= DROPPED.length
    )
      return message;
    const shorter = { ...message, content: DROPPED };
    total -= size(message) - size(shorter);
    shortened = true;
    return shorter;
  });
  if (!shortened) return kept;
  // Signed thoughts only count together with the exact conversation they came from.
  return kept.map((message) => {
    if (message.role !== "assistant" || !message.reasoning_details) return message;
    const { reasoning_details: _signed, ...rest } = message;
    return rest;
  });
}

/**
 * Works until the model answers without a tool call or the step limit is reached.
 * `messages` is extended in place and stays valid when the run is stopped half-way:
 * an assistant message is only added together with all its tool results.
 */
export async function runSteps({
  messages,
  runTool,
  maxSteps,
  ask,
  signal,
  onStep,
  onText,
  onTokens,
  reviewCodeCompletion,
}: {
  messages: ChatMessage[];
  /** `label` is what the person sees of this step. Without one it stays unmentioned. */
  runTool: (call: ToolCall, signal: AbortSignal) => Promise<{ output: string; label?: string }>;
  maxSteps: number;
  ask: (messages: ChatMessage[], signal: AbortSignal) => Promise<Completion>;
  signal: AbortSignal;
  onStep: (label: string, failed: boolean) => void;
  /** `last` tells the answer from what a model says while it is still working. */
  onText: (text: string, last: boolean) => void;
  onTokens: (tokens: number) => void;
  /** Alo Code alone can check whether this task produced a real draft change. */
  reviewCodeCompletion?: () => boolean;
}): Promise<AgentEnd> {
  let reviews = 0;
  let toolsSinceReview = false;
  let failedSinceReview = false;
  for (let step = 0; step < maxSteps; step++) {
    signal.throwIfAborted();
    messages.splice(0, messages.length, ...shortenConversation(messages));
    const { message, tokens, cutOff } = await ask(messages, signal);
    signal.throwIfAborted();
    onTokens(tokens);
    if (!message.tool_calls?.length) {
      if (!message.content?.trim())
        throw new Error("Das Modell hat leer geantwortet. Wähle ein Modell mit Werkzeug-Nutzung.");
      // A plan-only response or a failed tool is not evidence that a coding task is finished.
      // Review at most twice, and never repeat a review with no new tool work between reviews.
      const review =
        !cutOff &&
        reviewCodeCompletion !== undefined &&
        step + 1 < maxSteps &&
        reviews < 2 &&
        (reviews === 0 || toolsSinceReview) &&
        (failedSinceReview || reviewCodeCompletion());
      onText(message.content.trim(), !cutOff && !review);
      messages.push(message);
      if (review) {
        reviews += 1;
        toolsSinceReview = false;
        failedSinceReview = false;
        onStep("Prüfe, ob der Auftrag wirklich fertig ist.", false);
        messages.push({
          role: "user",
          content:
            "[Interne Abschlussprüfung des laufenden Auftrags, keine neue Freigabe.] Vergleiche deinen Zwischenstand mit dem ursprünglichen Auftrag und den tatsächlichen Werkzeugergebnissen. Wenn Änderungen verlangt wurden, aber noch fehlen, führe sie jetzt mit passenden Werkzeugen aus. Bei einem Fehler prüfe die Ursache und wähle einen anderen zulässigen Weg statt denselben Versuch blind zu wiederholen. Keine Änderungen erfinden: Bei reinen Fragen oder tatsächlich fertiger Arbeit antworte abschließend. Wenn eine fehlende Berechtigung, ein Limit oder ein echter unlösbarer Blocker übrig bleibt, benenne ihn konkret. Halte die bestehende Dateifreigabe ein, umgehe keine Sperren, veröffentliche nichts und behaupte keine ausgeführten Tests.",
        });
        continue;
      }
      if (!cutOff) return "done";
      messages.push({ role: "user", content: "Deine Antwort wurde abgeschnitten. Mach weiter." });
      continue;
    }
    if (message.content?.trim()) onText(message.content.trim(), false);
    toolsSinceReview = true;
    const results: ChatMessage[] = [];
    for (const call of message.tool_calls) {
      let output: string;
      try {
        const result = await runTool(call, signal);
        output = limitOutput(result.output);
        if (result.label) onStep(result.label, false);
      } catch (error) {
        signal.throwIfAborted();
        const reason = error instanceof Error ? error.message : "Unbekannter Fehler.";
        failedSinceReview = true;
        output = `Fehler: ${reason}`;
        if (reviewCodeCompletion)
          output +=
            "\nPrüfe die Ursache und nutze, wenn möglich, einen anderen zulässigen Weg. Umgehe keine Berechtigungen oder gesperrten Dateien.";
        onStep(`${call.function.name}: ${reason}`, true);
      }
      results.push({ role: "tool", tool_call_id: call.id, content: output });
    }
    messages.push(message, ...results);
  }
  return "limit";
}
