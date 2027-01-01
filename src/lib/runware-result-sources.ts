import type { RunwareResult } from "./runware";

/** Result history and its local comparison image have different lifetimes. */
export type RunwareVisibleResult = {
  result: RunwareResult;
  source?: string;
};
export const RUNWARE_VISIBLE_RESULTS = 10;

/** A returning account has a new lease; equality of owner ids alone is not enough. */
export function isCurrentRunwareOwner(
  owner: string | null,
  epoch: number,
  currentOwner: string | null,
  currentEpoch: number,
): boolean {
  return owner !== null && owner === currentOwner && epoch === currentEpoch;
}

export function appendRunwareResult(
  entries: RunwareVisibleResult[],
  result: RunwareResult,
  source?: string,
): RunwareVisibleResult[] {
  return [
    { result, ...(source ? { source } : {}) },
    ...entries.filter((entry) => entry.result.id !== result.id),
  ].slice(0, RUNWARE_VISIBLE_RESULTS);
}

/** Preserve provider results (including actual costs), but not local comparison inputs. */
export function clearRunwareSources(entries: RunwareVisibleResult[]): RunwareVisibleResult[] {
  return entries.map((entry) => (entry.source === undefined ? entry : { result: entry.result }));
}

/** One dialog instance; close revokes all capabilities captured while it was open. */
export class RunwareSourceWindow {
  private generation = 0;
  private active = false;

  open() {
    this.generation += 1;
    this.active = true;
  }

  close() {
    this.active = false;
    this.generation += 1;
  }

  capture(): number | null {
    return this.active ? this.generation : null;
  }

  sourceFor(
    lease: number | null,
    request: { requestId: string; inputImage?: string },
    result: Pick<RunwareResult, "id" | "kind">,
  ): string | undefined {
    if (!this.active || lease === null || lease !== this.generation) return undefined;
    if (result.kind !== "image" || result.id !== request.requestId) return undefined;
    return request.inputImage || undefined;
  }
}
