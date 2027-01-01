/**
 * Defense in depth for the existing text-only openrouter/free request.
 * These request-level preferences cannot establish a full zero-cost guarantee:
 * provider-enforced account defaults and mandatory safety policies can still apply.
 * Do not turn off moderation/alignment/armor or claim the account was audited.
 */
export function openRouterFreeTextControls() {
  return {
    provider: { max_price: { prompt: 0, completion: 0, request: 0 } },
    plugins: [
      { id: "web", enabled: false },
      { id: "file-parser", enabled: false },
      { id: "fusion", enabled: false },
    ],
  };
}
