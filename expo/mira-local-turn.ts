import { trainingAction } from "./native-training-action.ts";
import { answerMiraCalculationCommand } from "./mira-local-metric.ts";
import {
  validateMiraVisualAnswer,
  type MiraVisualAnswer,
  type MiraVisualList,
  type MiraVisualMetricGrid,
} from "./mira-visual-answer.ts";
import { answerStudioTextCommand } from "./studio-text.ts";
import { answerMiraRaceCommand } from "./mira-race-operation.ts";
import { answerMiraStrengthCommand } from "./mira-strength-operation.ts";
import { answerMiraRecipeCommand } from "./mira-recipe-operation.ts";

export type NativeMiraTurnScope = {
  owner: string;
  epoch: number;
  current(): boolean;
};
export type NativeMiraMessage = {
  role: string;
  content: string;
  localTool?: true;
};
export type NativeMiraTurnResult = {
  reply: string;
  userContent: string;
  local: boolean;
};

export type NativeMiraDailyCommand =
  | "shopping-add"
  | "shopping-read"
  | "countdown-add"
  | "countdown-read"
  | "grade-add"
  | "grade-read"
  | "cards-add"
  | "cards-read"
  | "race-read";
export function nativeMiraDailyCommand(input: string): NativeMiraDailyCommand | null {
  const clean = input.trim();
  if (/^(?:bitte )?einkaufsliste hinzufügen(?:\s|:|$)/i.test(clean)) return "shopping-add";
  if (/^(?:bitte )?einkaufsliste anzeigen(?:\s|[.!?:]|$)/i.test(clean)) return "shopping-read";
  if (/^(?:bitte )?countdown hinzufügen(?:\s|:|$)/i.test(clean)) return "countdown-add";
  if (/^(?:bitte )?countdowns? anzeigen(?:\s|[.!?:]|$)/i.test(clean)) return "countdown-read";
  if (/^(?:bitte )?(?:note|punkte) eintragen(?:\s|:|$)/i.test(clean)) return "grade-add";
  if (/^(?:bitte )?noten anzeigen(?:\s|[.!?:]|$)/i.test(clean)) return "grade-read";
  if (/^(?:bitte )?lernkarten speichern(?:\s|:|$)/i.test(clean)) return "cards-add";
  if (/^(?:bitte )?lernkarten anzeigen(?:\s|[.!?:]|$)/i.test(clean)) return "cards-read";
  if (/^(?:bitte )?laufzeiten anzeigen(?:\s|[.!?:]|$)/i.test(clean)) return "race-read";
  return null;
}
export const NATIVE_MIRA_DAILY_EXAMPLES = [
  {
    id: "shopping-add",
    label: "Einkauf hinzufügen",
    prompt: "Einkaufsliste hinzufügen: Milch, Brot",
  },
  { id: "shopping-read", label: "Einkaufsliste anzeigen", prompt: "Einkaufsliste anzeigen" },
  {
    id: "countdown-add",
    label: "Countdown eintragen",
    prompt: "Countdown hinzufügen: 2027-04-05 | Ferien",
  },
  { id: "countdown-read", label: "Countdowns anzeigen", prompt: "Countdowns anzeigen" },
] as const;

const CALCULATOR_HELP =
  "Bitte eine gültige Rechnung oder Einheitenumrechnung eingeben, z. B. Berechne 17 * 24 oder 2,5 km in m. Lokal geprüft; keine KI-Anfrage.";
const explicitCalculator = /^(?:bitte )?(?:berechne|rechne um|rechne)(?:\s+|$)/i;

/** Same pure engines as Web Mira. Only the current message is processed. */
export function answerNativeMiraLocal(input: string): string | null {
  const tool = trainingAction(input);
  if (tool) return tool.reply;
  const text = answerStudioTextCommand(input);
  if (text !== null) return text;
  const race = answerMiraRaceCommand(input);
  if (race !== null) return race;
  const strength = answerMiraStrengthCommand(input);
  if (strength !== null) return strength.reply;
  const recipe = answerMiraRecipeCommand(input);
  if (recipe !== null) return recipe.reply;

  const clean = input.trim();
  if (!clean) return null;
  const question = clean.replace(/\?$/, "").trim();
  const answer = answerMiraCalculationCommand(clean);
  if (answer !== null) return answer.reply;

  // A malformed explicit local calculation is not a request for paid/free inference.
  if (explicitCalculator.test(question)) return CALCULATOR_HELP;
  return null;
}

/** Reconstruct only verified local visuals; never trust visual metadata from history.
 * No new persisted fields: legacy local pairs, cloud imports and provider history
 * retain their existing formats. A changed reply fails closed instead of being relabelled.
 */
function verifiedLocalVisualForPair(
  previous: unknown,
  message: unknown,
  account: NativeMiraTurnScope,
  expectedOwner: string,
  replyLimit: number,
  answer: (content: string) => { reply: string; visual?: unknown } | null,
): MiraVisualAnswer | null {
  const owner = account.owner;
  const epoch = account.epoch;
  const current = () =>
    account.current() &&
    !!owner &&
    owner === expectedOwner &&
    account.owner === owner &&
    account.epoch === epoch;
  if (!current()) return null;

  function localRecord(value: unknown): value is NativeMiraMessage {
    return (
      typeof value === "object" &&
      value !== null &&
      (value as NativeMiraMessage).localTool === true &&
      typeof (value as NativeMiraMessage).content === "string"
    );
  }
  if (
    !localRecord(previous) ||
    !localRecord(message) ||
    previous.role !== "user" ||
    message.role !== "assistant" ||
    previous.content.length > 2000 ||
    message.content.length > replyLimit
  )
    return null;
  const result = answer(previous.content);
  if (!result || result.reply !== message.content || !current()) return null;
  const visual = validateMiraVisualAnswer(result.visual);
  return current() ? visual : null;
}

export function nativeMiraLocalMetricForPair(
  previous: unknown,
  message: unknown,
  account: NativeMiraTurnScope,
  expectedOwner: string,
): MiraVisualMetricGrid | null {
  const visual = verifiedLocalVisualForPair(
    previous,
    message,
    account,
    expectedOwner,
    500,
    (content) => answerMiraStrengthCommand(content) ?? answerMiraCalculationCommand(content),
  );
  return visual?.type === "metricGrid" ? visual : null;
}

export function nativeMiraLocalRecipeListForPair(
  previous: unknown,
  message: unknown,
  account: NativeMiraTurnScope,
  expectedOwner: string,
): MiraVisualList | null {
  const visual = verifiedLocalVisualForPair(
    previous,
    message,
    account,
    expectedOwner,
    800,
    answerMiraRecipeCommand,
  );
  return visual?.type === "list" ? visual : null;
}

export const NATIVE_MIRA_LOCAL_EXAMPLES = [
  { id: "calculate", label: "Rechner", prompt: "Berechne 17 * 24" },
  { id: "conversion", label: "Einheiten", prompt: "2,5 km in m" },
  {
    id: "text",
    label: "Text bearbeiten",
    prompt: "Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel",
  },
  {
    id: "race",
    label: "Lauf und Kraft auswerten",
    prompt: "Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02",
  },
  {
    id: "strength",
    label: "Kraftwerte (1RM)",
    prompt: "1RM 100 kg x 5",
  },
  {
    id: "recipe",
    label: "Portionen umrechnen",
    prompt: "Rezept von 2 auf 4 Portionen:\n100 g Mehl\n200 ml Wasser",
  },
] as const;

/** Local-only inputs/results cannot enter a later provider request as conversation context.
 * Retain at most the latest seven complete provider pairs (matching miraBody's
 * 15-message cap with the new question), scanning no more than 128 recent pairs.
 * Stop at any inconsistent historical record. The transport applies its own
 * length and UTF-8 byte restrictions before sending.
 */
export function nativeMiraProviderHistory(history: NativeMiraMessage[]): NativeMiraMessage[] {
  const retained: NativeMiraMessage[] = [];
  for (
    let i = history.length - 2;
    i >= 0 && i >= history.length - 256 && retained.length < 14;
    i -= 2
  ) {
    const user = history[i];
    const assistant = history[i + 1];
    if (
      user?.role !== "user" ||
      assistant?.role !== "assistant" ||
      typeof user.content !== "string" ||
      typeof assistant.content !== "string"
    )
      break;
    if (user.localTool === true || assistant.localTool === true) continue;
    // Ratings and all other local metadata stay off the provider boundary.
    retained.unshift(
      { role: user.role, content: user.content },
      { role: assistant.role, content: assistant.content },
    );
  }
  return retained;
}

/** One owner-bound turn. Pure local commands and explicit owner-device actions never reach the provider. */
export async function runNativeMiraTurn({
  account,
  expectedOwner,
  signal,
  content,
  history,
  provider,
  localAction,
}: {
  account: NativeMiraTurnScope;
  expectedOwner: string;
  signal: AbortSignal;
  content: string;
  history: NativeMiraMessage[];
  provider: (content: string, history: NativeMiraMessage[]) => Promise<string>;
  localAction?: (
    command: NativeMiraDailyCommand,
    content: string,
    current: () => boolean,
  ) => Promise<string>;
}): Promise<NativeMiraTurnResult> {
  const owner = account.owner;
  const epoch = account.epoch;
  function assertCurrent() {
    if (
      signal.aborted ||
      !owner ||
      owner !== expectedOwner ||
      account.owner !== owner ||
      account.epoch !== epoch ||
      !account.current()
    )
      throw Error("Bitte melde dich erneut an.");
  }

  assertCurrent();
  const command = nativeMiraDailyCommand(content);
  if (command) {
    const current = () => {
      try {
        assertCurrent();
        return true;
      } catch {
        return false;
      }
    };
    const reply = localAction
      ? await localAction(command, content, current)
      : "Das lokale Werkzeug ist noch nicht verfügbar. Keine KI-Anfrage.";
    assertCurrent();
    return { reply, userContent: content, local: true };
  }
  const localAnswer = answerNativeMiraLocal(content);
  assertCurrent();
  if (localAnswer !== null) return { reply: localAnswer, userContent: content, local: true };
  const clean = content.trim();
  const reply = await provider(clean, nativeMiraProviderHistory(history));
  assertCurrent();
  return { reply, userContent: clean, local: false };
}

export function nativeMiraTurnMessages(result: NativeMiraTurnResult): NativeMiraMessage[] {
  const origin = result.local ? { localTool: true as const } : {};
  return [
    { role: "user", content: result.userContent, ...origin },
    { role: "assistant", content: result.reply, ...origin },
  ];
}
