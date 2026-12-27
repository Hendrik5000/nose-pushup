// Planning labels only: these IDs never grant an agent access or dispatch an instruction.
const AGENT_IDS = ["mira", "codex", "jarvis", "cue", "lovable", "claude"] as const;
type LeitstelleAgent = (typeof AGENT_IDS)[number];

export type LeitstelleTask = {
  id: string;
  title: string;
  kind: "Aufgabe" | "Feature" | "Idee";
  priority: "Normal" | "Hoch" | "Niedrig";
  status: "Geplant" | "In Arbeit" | "Erledigt";
  due: string;
  note: string;
  assignee?: LeitstelleAgent;
  workArea?: string;
};

export async function withLeitstelleAdmin<T>(
  userId: unknown,
  anonymous: unknown,
  getRole: () => Promise<{ data: unknown; error: unknown }>,
  load: () => T | Promise<T>,
): Promise<T> {
  if (typeof userId !== "string" || !userId.trim() || anonymous === true || anonymous === "true")
    throw new Error("Not authorized");
  const { data, error } = await getRole();
  if (error != null || data !== true) throw new Error("Not authorized");
  return load();
}

export function parseLeitstellePlan(value: unknown): LeitstelleTask[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const ids = new Set<string>();
  const result: LeitstelleTask[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const { id, title, kind, priority, status, due, note, assignee, workArea } = entry;
    if (
      typeof id !== "string" ||
      !id ||
      id.length >= 90 ||
      ids.has(id) ||
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 100 ||
      !["Aufgabe", "Feature", "Idee"].includes(kind) ||
      !["Normal", "Hoch", "Niedrig"].includes(priority) ||
      !["Geplant", "In Arbeit", "Erledigt"].includes(status) ||
      typeof due !== "string" ||
      (due !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(due)) ||
      typeof note !== "string" ||
      note.length > 350 ||
      (assignee !== undefined && !AGENT_IDS.includes(assignee)) ||
      (workArea !== undefined &&
        (typeof workArea !== "string" || !workArea.trim() || workArea.length > 80))
    )
      return null;
    ids.add(id);
    result.push({
      id,
      title,
      kind,
      priority,
      status,
      due,
      note,
      ...(assignee === undefined ? {} : { assignee }),
      ...(workArea === undefined ? {} : { workArea: workArea.trim() }),
    });
  }
  return result;
}

export function isLeitstelleSave(
  event: Pick<MessageEvent, "origin" | "source" | "data">,
  frame: Window | null,
  token: string,
): { request: number; tasks: LeitstelleTask[] } | null {
  if (!frame || event.origin !== "null" || event.source !== frame) return null;
  const value = event.data;
  if (
    value?.type !== "alo:leitstelle:save:v1" ||
    value.token !== token ||
    !Number.isSafeInteger(value.request) ||
    value.request < 1
  )
    return null;
  const tasks = parseLeitstellePlan(value.tasks);
  return tasks ? { request: value.request, tasks } : null;
}
