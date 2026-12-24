export type TaskStep = { id: string; title: string; done: boolean };
export type TaskChecklist = { steps: TaskStep[]; nextId: string | null };
export type TaskStepAction =
  | { type: "add"; id: string; title: string }
  | { type: "toggle"; id: string; done: boolean }
  | { type: "move"; id: string; direction: -1 | 1 }
  | { type: "mark"; id: string | null }
  | { type: "remove"; id: string };

export const MAX_TASK_STEPS = 20;
export const MAX_TASK_STEP_TITLE = 120;

export function readTaskChecklist(body: Record<string, unknown>): TaskChecklist | null {
  const raw = body.taskChecklist;
  if (raw === undefined) return { steps: [], nextId: null };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { steps, nextId } = raw as Partial<TaskChecklist>;
  if (!Array.isArray(steps) || steps.length > MAX_TASK_STEPS) return null;
  const ids = new Set<string>();
  for (const step of steps) {
    if (
      !step ||
      typeof step.id !== "string" ||
      !step.id ||
      step.id.length > 100 ||
      ids.has(step.id) ||
      typeof step.title !== "string" ||
      !step.title.trim() ||
      step.title.length > MAX_TASK_STEP_TITLE ||
      typeof step.done !== "boolean"
    )
      return null;
    ids.add(step.id);
  }
  if (
    nextId !== null &&
    (typeof nextId !== "string" || !steps.some((step) => step.id === nextId && !step.done))
  )
    return null;
  return { steps: steps.map(({ id, title, done }) => ({ id, title, done })), nextId };
}

export function changeTaskChecklist(
  list: TaskChecklist,
  action: TaskStepAction,
): TaskChecklist | null {
  const steps = list.steps.map((step) => ({ ...step }));
  let nextId = list.nextId;
  if (action.type === "add") {
    const title = action.title.trim();
    if (
      !title ||
      title.length > MAX_TASK_STEP_TITLE ||
      !action.id ||
      action.id.length > 100 ||
      steps.length >= MAX_TASK_STEPS ||
      steps.some((s) => s.id === action.id)
    )
      return null;
    steps.push({ id: action.id, title, done: false });
  } else if (action.type === "mark") {
    if (action.id !== null && !steps.some((s) => s.id === action.id && !s.done)) return null;
    nextId = action.id;
  } else {
    const index = steps.findIndex((s) => s.id === action.id);
    if (index < 0) return null;
    if (action.type === "toggle") {
      steps[index].done = action.done;
      if (action.done && nextId === action.id) nextId = null;
    } else if (action.type === "remove") {
      steps.splice(index, 1);
      if (nextId === action.id) nextId = null;
    } else {
      const target = index + action.direction;
      if (target < 0 || target >= steps.length) return null;
      [steps[index], steps[target]] = [steps[target], steps[index]];
    }
  }
  return { steps, nextId };
}

/** A form only changes its own displayed checklist. Other task fields survive untouched. */
export function patchTaskChecklist(
  current: Record<string, unknown>,
  expected: TaskChecklist,
  action: TaskStepAction,
): Record<string, unknown> | null {
  const actual = readTaskChecklist(current);
  if (!actual || JSON.stringify(actual) !== JSON.stringify(expected)) return null;
  const updated = changeTaskChecklist(actual, action);
  return updated ? { ...current, taskChecklist: updated } : null;
}

export function taskChecklistText(list: TaskChecklist) {
  return list.steps.map((step) => `- [${step.done ? "x" : " "}] ${step.title}`).join("\n");
}
