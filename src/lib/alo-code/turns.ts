import type { WorkStep, WorkStepKind } from "@/lib/work-steps";
import type { AloCodeState, LogEntry } from "./session";

/** One task in Alo Code with everything that belongs to it. */
export type CodeTurn = {
  id: number;
  task: string;
  startedAt: number;
  endedAt: number;
  steps: WorkStep[];
  /** What Alo Code said at the end. */
  answer: string;
  /** Why it ended without being done, for example at the limit. */
  closing: string;
};

const KINDS: ReadonlyArray<[RegExp, WorkStepKind]> = [
  [/^Dateien aufgelistet/, "list"],
  [/^Gesucht/, "search"],
  [/^Gelesen/, "file"],
  [/^(Geändert|Geschrieben)/, "edit"],
  [/^Gelöscht/, "delete"],
  [/^Skill genutzt/, "skill"],
];
export const codeStepKind = (label: string): WorkStepKind =>
  KINDS.find(([pattern]) => pattern.test(label))?.[1] ?? "note";

/** The person need not know what the tools are called. */
const withoutTool = (text: string) => text.replace(/^[a-z_]+: /, "");

/** The log is one long list. Here every task gets its own steps and its own answer. */
export function codeTurns(log: readonly LogEntry[]): CodeTurn[] {
  const turns: CodeTurn[] = [];
  let said: LogEntry[] = [];
  for (const entry of log) {
    if (entry.kind === "task") {
      said = [];
      turns.push({
        id: entry.id,
        task: entry.text,
        startedAt: entry.at,
        endedAt: entry.at,
        steps: [],
        answer: "",
        closing: "",
      });
      continue;
    }
    const turn = turns.at(-1);
    if (!turn) continue;
    turn.endedAt = entry.at;
    turn.closing = entry.kind === "note" ? entry.text : "";
    if (entry.kind === "answer") {
      // An answer that was cut off arrives in several parts.
      said.push(entry);
      turn.answer = said.map(({ text }) => text).join("\n\n");
      continue;
    }
    if (entry.kind !== "note") {
      // It kept working, so what it said before was not the answer yet.
      turn.steps.push(...said.map(({ id, text }) => ({ id, kind: "note" as const, text })));
      said = [];
      turn.answer = "";
    }
    turn.steps.push({
      id: entry.id,
      kind: entry.kind === "step" ? codeStepKind(entry.text) : entry.kind,
      text: entry.kind === "failed" ? withoutTool(entry.text) : entry.text,
    });
  }
  return turns;
}

export const CODE_STAGES = ["Auftrag", "Entwurf", "Pull Request", "Tests"] as const;

/** How many stages are done. Only what really happened counts, so tests stay open until asked. */
export function codeStage(
  state: Pick<AloCodeState, "log" | "changes" | "published" | "work" | "checks" | "busy">,
): number {
  if (!state.log.length) return 0;
  if (!state.changes.length || state.busy === "running") return 1;
  if (!state.published || !state.work?.url) return 2;
  const passed = state.checks?.length && state.checks.every((job) => job.state === "passed");
  return passed ? 4 : 3;
}
