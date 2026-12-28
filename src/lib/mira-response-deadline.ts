export const MIRA_PROVIDER_DEADLINE_MS = 35_000;
/** A whole app takes longer to write than a chat answer. */
export const MIRA_AUTHORING_DEADLINE_MS = 55_000;
export const MIRA_CHAT_DEADLINE_MS = 45_000;
export const MIRA_CONTEXT_DEADLINE_MS = 10_000;

export class MiraResponseTimeout extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MiraResponseTimeout";
  }
}

/** Bound the user-visible wait even if a transport or middleware ignores cancellation. */
export async function withMiraResponseDeadline<T>(
  start: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  message: string,
  stop?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const deadline = new Promise<never>((_, reject) => {
    cancel = () => {
      reject(stop?.reason ?? new Error("aborted"));
      controller.abort();
    };
    if (stop?.aborted) cancel();
    else stop?.addEventListener("abort", cancel);
    timer = setTimeout(() => {
      const error = new MiraResponseTimeout(message);
      reject(error);
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => start(controller.signal)), deadline]);
  } finally {
    clearTimeout(timer);
    if (cancel) stop?.removeEventListener("abort", cancel);
  }
}
