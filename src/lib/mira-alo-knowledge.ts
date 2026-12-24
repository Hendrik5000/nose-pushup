import { getMiraProductKnowledge } from "./mira-product-knowledge";

/** Backward-compatible product context entry point, sourced from current app registries. */
export function getMiraAloKnowledgeContext(userMessage: string): string | null {
  return getMiraProductKnowledge(userMessage);
}
