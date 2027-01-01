import type { SpotlightLease } from "./spotlight-scope";

const QUERY_LIMIT = 120; // Native Spotlight input bound.
const DRAFT_LIMIT = 6000; // Existing Native Mira composer bound.
export type SpotlightDraftStatus = "ready" | "stale" | "busy" | "invalid" | "too-long";
type DraftResult =
  { status: "ready"; draft: string } | { status: Exclude<SpotlightDraftStatus, "ready"> };

/** Also used to determine whether the explicit Spotlight action is visible. */
export function spotlightMiraQuery(query: unknown): string | null {
  if (typeof query !== "string" || query.length > QUERY_LIMIT) return null;
  for (const character of query) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) return null;
  }
  const typed = query.trim().replace(/\s+/g, " ");
  return typed.length >= 2 ? typed : null;
}

/** A single explicit, local handoff of the typed query. No search results, private
 * context, generated answer, history, provider, storage or other account data.
 * The current draft stays intact on all failure branches.
 */
export function prepareSpotlightMiraDraft(
  source: SpotlightLease,
  target: SpotlightLease,
  query: unknown,
  currentDraft: string,
  blocked: boolean,
): DraftResult {
  if (
    !source ||
    !target ||
    source.owner !== target.owner ||
    source.epoch !== target.epoch ||
    !source.current() ||
    !target.current()
  )
    return { status: "stale" };
  if (blocked) return { status: "busy" };
  const typed = spotlightMiraQuery(query);
  if (!typed) return { status: "invalid" };
  const draft = currentDraft.length ? currentDraft + "\n" + typed : typed;
  if (draft.length > DRAFT_LIMIT) return { status: "too-long" };
  return { status: "ready", draft };
}
