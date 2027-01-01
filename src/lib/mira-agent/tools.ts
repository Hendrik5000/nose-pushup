import { contextToSystemBlock } from "@/lib/mira-context-presentation";
import { calendarDate, readCalendar } from "@/lib/alo-calendar";
import { getMiraGrants, listAlo } from "@/lib/alo-store";
import type { ToolCall } from "@/lib/alo-code/omniroute";
import type { MiraComputerLease } from "@/lib/mira-computer/session";
import { answerMiraLocalTool } from "@/lib/mira-local-tool-answers";
import { runMiraPureOperation } from "@/lib/mira-pure-operations";
import { miraReadPage, miraWebSearch, type MiraWebResult } from "@/lib/mira-browser";
import { containsPrivateBrowserAddress } from "@/lib/browser-link-privacy";
import {
  MIRA_ACTION_SCHEMA_VERSION,
  validateMiraActionCard,
  type MiraActionCard,
} from "@/lib/mira-action-cards";
import { ALO_TOOL_CATALOG } from "@/lib/alo-tool-catalog";
import { AGENT_AREAS, MAX_PLAN_STEPS, type AgentAccess, type AgentArea } from "./definitions";

export type AgentPlan = { steps: string[]; finished: number };
export type AgentStepKind = "search" | "read" | "data" | "propose" | "code";
export type AgentSource = { title: string; url: string };
export const MAX_PROPOSALS = 12;
const MAX_ROWS = 40;
const NETWORK_TOOLS = new Set(["search_web", "read_page", "mira_browser"]);

/** Research first. Once private task workspace data exists, it may not reach other web services. */
export function createAgentToolRunGuard() {
  let computerUsed = false;
  return (name: string, signal: AbortSignal) => {
    signal.throwIfAborted();
    if (computerUsed && NETWORK_TOOLS.has(name))
      throw new Error(
        "Nach Nutzung des Arbeitscomputers ist das Internet für diesen Auftrag gesperrt. Recherchiere zuerst oder starte einen neuen Auftrag.",
      );
    if (name === "computer") computerUsed = true;
  };
}

/** Everything a task collects. The session shows it; only a click ever saves a proposal. */
export type AgentDesk = {
  userId: string;
  access: AgentAccess;
  computer?: MiraComputerLease;
  /** Addresses the agent may open. It cannot invent one, so no page can lure data out. */
  known: Set<string>;
  onPlan: (plan: AgentPlan) => void;
  onStep: (kind: AgentStepKind, text: string) => void;
  onSource: (source: AgentSource) => void;
  proposals: () => readonly MiraActionCard[];
  onProposal: (card: MiraActionCard) => void;
  onCodeTask: (task: string) => void;
};
type Reach = {
  search: (query: string) => Promise<MiraWebResult[]>;
  read: (url: string) => Promise<string>;
  health: (userId: string) => Promise<string>;
};

const readHealth = async (userId: string) => {
  const { buildAppContext } = await import("@/lib/ai-context");
  // Chats stay out: this area is about training and health only.
  return contextToSystemBlock(await buildAppContext(userId, { training: true, rooms: [] }));
};
const REACH: Reach = { search: miraWebSearch, read: miraReadPage, health: readHealth };

const AREA_NAMES: Record<AgentArea, string> = {
  tasks: "Aufgaben",
  calendar: "Kalender",
  notes: "Notizen",
  health: "Training und Gesundheit",
};

const addressOf = (value: string): string | null => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
};
/** What a person wrote into the task counts as their own choice of pages. */
export function addressesIn(text: string): string[] {
  return (text.match(/https?:\/\/[^\s<>"]+/gi) ?? []).flatMap(
    (raw) => addressOf(raw.replace(/[),.;!?]+$/, "")) ?? [],
  );
}

const line = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

async function lookAt(area: AgentArea, userId: string, reach: Reach): Promise<string> {
  if (area === "calendar") {
    const today = calendarDate();
    const entries = readCalendar(userId)
      .filter(({ date }) => date >= today)
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    return entries.length
      ? entries
          .slice(0, MAX_ROWS)
          .map(({ date, time, title }) => `${date} ${time} ${title}`)
          .join("\n")
      : "Keine kommenden Termine.";
  }
  if (area === "health") {
    if (!getMiraGrants(userId).training)
      throw new Error(
        "Training und Gesundheit sind für Mira nicht freigegeben. Der Mensch kann das in den Mira-Einstellungen ändern.",
      );
    return reach.health(userId);
  }
  const rows = listAlo(area === "tasks" ? "task" : "capture", userId).filter(
    (row) => !row.conflict && !(area === "tasks" && row.body.done),
  );
  const lines = rows.slice(-MAX_ROWS).flatMap(({ body }) => {
    const title = line(body.title, 120);
    const text = line(body.text, 400);
    if (!title && !text) return [];
    const due = area === "tasks" && line(body.due, 10);
    return [
      `- ${title}${due ? ` (fällig ${due})` : ""}${text && text !== title ? `: ${text}` : ""}`,
    ];
  });
  return lines.join("\n") || (area === "tasks" ? "Keine offenen Aufgaben." : "Keine Notizen.");
}

function readAction(value: unknown): MiraActionCard {
  let raw = value;
  if (typeof raw === "string")
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new Error("action ist kein gültiges JSON.");
    }
  const card =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? validateMiraActionCard({ ...raw, schemaVersion: MIRA_ACTION_SCHEMA_VERSION })
      : null;
  if (!card) throw new Error("Diese Form gibt es nicht. Halte dich genau an die Liste.");
  return card;
}

export async function runAgentTool(
  call: ToolCall,
  desk: AgentDesk,
  signal: AbortSignal,
  reach: Reach = REACH,
): Promise<{ output: string }> {
  let args: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(call.function.arguments || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    args = parsed as Record<string, unknown>;
  } catch {
    throw new Error("Die Angaben waren kein gültiges JSON.");
  }
  const exact = (keys: string[]) =>
    Object.keys(args).length === keys.length && keys.every((key) => Object.hasOwn(args, key));
  const need = (key: string, max: number) => {
    const value = line(args[key], max);
    if (!value) throw new Error(`${key} fehlt.`);
    return value;
  };
  const allowed = (what: keyof AgentAccess, name: string) => {
    if (!desk.access[what]) throw new Error(`${name} für diesen Auftrag nicht freigegeben.`);
  };

  switch (call.function.name) {
    case "computer": {
      signal.throwIfAborted();
      if (!desk.computer) throw new Error("Arbeitscomputer nicht verfügbar.");
      const result = desk.computer.run(args, signal);
      desk.onStep("read", "Arbeitscomputer: " + result.summary);
      return { output: result.output };
    }
    case "calculate_with_alo": {
      signal.throwIfAborted();
      if (!exact(["input"])) throw new Error("Unbekannte Werkzeugargumente.");
      const input = typeof args.input === "string" ? args.input.trim() : "";
      if (!input || input.length > 2000) throw new Error("Ungültige Eingabe.");
      const answer = answerMiraLocalTool(input);
      if (!answer) throw new Error("Keine passende lokale Berechnung. Bitte Eingabe präzisieren.");
      desk.onStep("read", "Lokales Alo-Werkzeug verwendet");
      return { output: answer.reply };
    }
    case "use_alo_tool": {
      signal.throwIfAborted();
      if (
        !exact(["operation", "parameters"]) ||
        typeof args.operation !== "string" ||
        typeof args.parameters !== "string" ||
        args.parameters.length > 12_000
      )
        throw new Error("Ungültige Werkzeugdaten.");
      let parameters: unknown;
      try {
        parameters = JSON.parse(args.parameters);
      } catch {
        throw new Error("Werkzeugdaten sind kein gültiges JSON.");
      }
      const result = runMiraPureOperation(args.operation, parameters);
      desk.onStep("read", `Alo-Werkzeug ausgeführt: ${result.operation}`);
      return { output: result.output };
    }
    case "list_alo_tools":
      desk.onStep("read", "Werkzeugkatalog angesehen");
      return {
        output: ALO_TOOL_CATALOG.map(
          ({ id, title, description }) => `${id}: ${title} — ${description}`,
        ).join("\n"),
      };
    case "update_plan": {
      const steps = (Array.isArray(args.steps) ? args.steps : [])
        .map((step) => line(step, 120))
        .filter(Boolean)
        .slice(0, MAX_PLAN_STEPS);
      if (!steps.length) throw new Error("steps fehlt.");
      const finished = Number(args.finished);
      desk.onPlan({
        steps,
        finished: Number.isInteger(finished) ? Math.min(Math.max(finished, 0), steps.length) : 0,
      });
      return { output: "Plan angezeigt." };
    }
    case "look_at_alo": {
      allowed("data", "Persönliche Daten sind");
      const area = AGENT_AREAS.find((entry) => entry === args.area);
      if (!area) throw new Error(`area muss eines davon sein: ${AGENT_AREAS.join(", ")}.`);
      const output = await lookAt(area, desk.userId, reach);
      desk.onStep("data", `${AREA_NAMES[area]} angesehen`);
      return { output };
    }
    case "search_web": {
      allowed("web", "Das Internet ist");
      const query = need("query", 200);
      if (containsPrivateBrowserAddress(query))
        throw new Error("Private Adressen gehören nicht in eine Suche.");
      const found = await reach.search(query);
      signal.throwIfAborted();
      desk.onStep("search", `Gesucht: ${query}`);
      for (const { url } of found) {
        const address = addressOf(url);
        if (address) desk.known.add(address);
      }
      return {
        output: found.length
          ? found.map(({ title, url, snippet }) => `${title}\n${url}\n${snippet}`).join("\n\n")
          : "Keine Treffer. Versuche andere Wörter.",
      };
    }
    case "read_page": {
      allowed("web", "Das Internet ist");
      const url = addressOf(need("url", 2000));
      if (!url || !desk.known.has(url))
        throw new Error("Nur Adressen aus den Suchergebnissen oder aus dem Auftrag.");
      const text = await reach.read(url);
      signal.throwIfAborted();
      const title = new URL(url).hostname.replace(/^www\./, "");
      if (!text.trim()) throw new Error(`${title} ließ sich nicht lesen.`);
      desk.onStep("read", `Gelesen: ${title}`);
      desk.onSource({ title, url });
      return { output: text };
    }
    case "propose_action": {
      const card = readAction(args.action);
      const same = JSON.stringify(card);
      const before = desk.proposals();
      if (before.some((entry) => JSON.stringify(entry) === same))
        return { output: "Das liegt schon bereit." };
      if (before.length >= MAX_PROPOSALS)
        throw new Error(`Mehr als ${MAX_PROPOSALS} Vorschläge auf einmal gehen nicht.`);
      desk.onProposal(card);
      desk.onStep("propose", "Vorschlag vorbereitet");
      return { output: "Liegt zur Bestätigung bereit. Noch nicht gespeichert." };
    }
    case "hand_to_code": {
      const task = typeof args.task === "string" ? args.task.trim().slice(0, 12_000) : "";
      if (!task) throw new Error("task fehlt.");
      desk.onCodeTask(task);
      desk.onStep("code", "Auftrag für Alo Code vorbereitet");
      return { output: "Liegt bereit. Der Mensch startet ihn selbst in Alo Code." };
    }
    default:
      throw new Error("Unbekanntes Werkzeug.");
  }
}
