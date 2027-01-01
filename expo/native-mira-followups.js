import { buildMiraFollowups } from "./mira-followup-suggestions.ts";

function currentAccount(account, owner) {
  return (
    typeof owner === "string" &&
    account?.owner === owner &&
    Number.isSafeInteger(account.epoch) &&
    typeof account.current === "function" &&
    account.current() === true
  );
}

function lastQuestion(history) {
  for (let index = history.length - 2; index >= 0; index--) {
    if (history[index]?.role === "user") return history[index];
  }
  return null;
}

function visibleContext({ account, owner, generation, history, route, draft, blocked }) {
  return (
    currentAccount(account, owner) &&
    Number.isSafeInteger(generation) &&
    Array.isArray(history) &&
    route === "Mira" &&
    typeof draft === "string" &&
    !draft.trim() &&
    blocked === false
  );
}

// Only the actual latest answer can offer the shared deterministic Web prompts.
// The captured references and strings are transient and never stored or sent.
export function nativeMiraFollowupSnapshot(context) {
  if (!visibleContext(context)) return null;
  const { account, owner, generation, history } = context;
  const answer = history.at(-1);
  if (answer?.role !== "assistant" || typeof answer.content !== "string") return null;
  const question = lastQuestion(history);
  // Native Mira's composer and its speech mode currently use German.
  const options = buildMiraFollowups(question?.content, answer.content, "de");
  if (!options.length) return null;
  return {
    owner,
    epoch: account.epoch,
    generation,
    answer,
    answerContent: answer.content,
    question,
    questionContent: question?.content,
    options,
  };
}

// A tap recomputes the permitted fixed prompt from the current real answer.
// Never execute a prompt supplied by a rendered/stale UI object; never submit.
export function chooseNativeMiraFollowup(snapshot, id, context) {
  if (!visibleContext(context) || !snapshot) return null;
  const { account, owner, generation, history } = context;
  const answer = history.at(-1);
  const question = lastQuestion(history);
  if (
    snapshot.owner !== owner ||
    snapshot.epoch !== account.epoch ||
    snapshot.generation !== generation ||
    snapshot.answer !== answer ||
    snapshot.answerContent !== answer?.content ||
    snapshot.question !== question ||
    snapshot.questionContent !== question?.content ||
    answer?.role !== "assistant" ||
    !Array.isArray(snapshot.options) ||
    !snapshot.options.some((option) => option.id === id)
  )
    return null;
  const choice = buildMiraFollowups(question?.content, answer.content, "de").find(
    (option) => option.id === id,
  );
  return choice?.prompt ?? null;
}
