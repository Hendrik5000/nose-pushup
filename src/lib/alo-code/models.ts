import { isAutomaticModel, isFreeCodeModel } from "./omniroute";

/**
 * Model families known for programming with tools, strongest first. Only names decide here, so a
 * new version of a family is found without a change to this list.
 */
const FAMILIES = [
  /claude.*(fable|mythos)/,
  /claude.*opus/,
  /codex/,
  /(^|\/)gpt-?\d/,
  /gemini.*pro/,
  /claude.*sonnet/,
  /(^|\/)grok/,
  /deepseek/,
  /(^|\/|-)glm/,
  /kimi/,
  /qwen.*(coder|max)/,
];
const SMALL_OR_OTHER =
  /(^|[^a-z])(mini|nano|lite|flash|haiku|small|tiny|image|audio|tts|speech|whisper|embed|embedding|rerank|moderation|realtime|video|oss|distill|free)([^a-z]|$)/;

function version(id: string): number[] {
  // A date at the end is not a version.
  return [...id.replace(/\d{6,}|20\d\d-\d\d-\d\d/g, "").matchAll(/\d+/g)].map(([part]) =>
    Number(part),
  );
}
function newer(a: string, b: string): number {
  const [left, right] = [version(a), version(b)];
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (right[index] ?? -1) - (left[index] ?? -1);
    if (difference) return difference;
  }
  return a.length - b.length || a.localeCompare(b);
}

/** Kinds that cannot hold a conversation with tools at all. */
const NO_CONVERSATION =
  /(^|[^a-z])(image|audio|tts|speech|whisper|embed|embedding|embeddings|rerank|moderation|video)([^a-z]|$)/;

/** Everything else a person may choose here: no automatic routing, nothing without text. */
export const otherModels = (ids: readonly string[], shown: readonly string[]): string[] =>
  ids.filter(
    (id) =>
      !shown.includes(id) &&
      !isAutomaticModel(id) &&
      !NO_CONVERSATION.test(id.toLowerCase()) &&
      !isFreeCodeModel(id),
  );

/** The newest strong model of each family this OmniRoute offers. */
export function strongModels(ids: readonly string[], count = 4): string[] {
  const usable = ids.filter(
    (id) => !SMALL_OR_OTHER.test(id.toLowerCase()) && !isAutomaticModel(id),
  );
  const taken = new Set<string>();
  for (const family of FAMILIES) {
    const best = usable
      .filter((id) => !taken.has(id) && family.test(id.toLowerCase()))
      .sort(newer)[0];
    if (best) taken.add(best);
    if (taken.size >= count) break;
  }
  return [...taken];
}
