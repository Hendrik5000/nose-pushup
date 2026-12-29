import { getAloOwner, subscribeAloOwner } from "@/lib/alo-store";
import { runAgent, systemPrompt, TOOLS } from "./agent";
import {
  GitHubRepository,
  GitHubStatusError,
  parseRepositoryName,
  repairReport,
  type CheckedJob,
  type PublishedWork,
} from "./github";
import {
  complete,
  FREE_CODE_MODEL,
  mayUseModel,
  listModels,
  normalizeOmniRouteUrl,
  type ChatMessage,
  type OmniRouteConnection,
} from "./omniroute";
import { withSkills } from "./skills";
import { Workspace, type StagedFile } from "./workspace";

export const STEP_LIMITS = [10, 25, 50] as const;
export const DEFAULT_MODEL = FREE_CODE_MODEL;

export type LogEntry = {
  id: number;
  kind: "task" | "answer" | "step" | "failed" | "note";
  text: string;
};
export type AloCodeState = {
  connection: null | {
    host: string;
    repository: string;
    baseBranch: string;
    incomplete: boolean;
    models: string[];
  };
  busy: null | "connecting" | "running" | "publishing" | "checking";
  log: LogEntry[];
  changes: StagedFile[];
  /** The current changes are already on the branch. */
  published: boolean;
  work: PublishedWork | null;
  /** What GitHub Actions said about the published commit, after a click. */
  checks: CheckedJob[] | null;
  tokens: number;
  error: string;
};
export type AloCodeSetup = {
  baseUrl: string;
  repository: string;
  model: string;
  maxSteps: number;
  /** More thinking per step: slower, and usually more expensive. */
  thorough: boolean;
};

const EMPTY: AloCodeState = {
  connection: null,
  busy: null,
  log: [],
  changes: [],
  published: false,
  work: null,
  checks: null,
  tokens: 0,
  error: "",
};
const setupKey = (userId: string) => `alo-code-setup:${userId}`;

/** Address, repository and model only. Keys are never written to browser storage. */
export function readSetup(userId: string): AloCodeSetup {
  const setup: AloCodeSetup = {
    baseUrl: "http://localhost:20128",
    repository: "",
    model: DEFAULT_MODEL,
    maxSteps: 25,
    thorough: false,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(setupKey(userId)) ?? "{}") as Record<
      string,
      unknown
    > | null;
    for (const key of ["baseUrl", "repository"] as const) {
      const value = saved?.[key];
      if (typeof value === "string" && value) setup[key] = value;
    }
    const steps = STEP_LIMITS.find((limit) => limit === saved?.maxSteps);
    if (steps) setup.maxSteps = steps;
    setup.thorough = saved?.thorough === true;
  } catch {
    // Without storage the form simply starts with its defaults.
  }
  return setup;
}

export function saveSetup(userId: string, change: Partial<AloCodeSetup>): void {
  try {
    localStorage.setItem(setupKey(userId), JSON.stringify({ ...readSetup(userId), ...change }));
  } catch {
    // Only a convenience for the next visit.
  }
}

type Live = {
  omniroute: OmniRouteConnection;
  github: GitHubRepository;
  workspace: Workspace;
  messages: ChatMessage[];
  reverted: string[];
};

/** One task. Both consents count for exactly this one and are never remembered. */
export type RunSetup = Pick<AloCodeSetup, "model" | "maxSteps" | "thorough"> & {
  /** Files may go to the person's OmniRoute and its provider. */
  confirmed: boolean;
  /** This model may cost money there. */
  paid: boolean;
  skills: readonly string[];
};

/**
 * One session per tab. It lives outside the page component, so a look at another
 * Alo area does not stop the agent. Signing out or switching accounts ends it.
 */
class AloCodeSession {
  private state = EMPTY;
  private live: Live | null = null;
  private aborter: AbortController | null = null;
  private owner: string | null = null;
  private nextId = 1;
  private readonly listeners = new Set<() => void>();

  constructor() {
    subscribeAloOwner(() => {
      if (this.owner && getAloOwner() !== this.owner) this.end();
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getState = () => this.state;

  private set(change: Partial<AloCodeState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private log(kind: LogEntry["kind"], text: string) {
    this.set({ log: [...this.state.log, { id: this.nextId++, kind, text }] });
  }

  /** Forgets keys, repository contents and unpublished changes. */
  end = () => {
    this.aborter?.abort();
    this.aborter = null;
    this.live = null;
    this.owner = null;
    this.set(EMPTY);
  };

  async connect(input: {
    userId: string;
    baseUrl: string;
    apiKey: string;
    repository: string;
    githubToken: string;
  }): Promise<void> {
    if (this.state.busy || !input.userId || getAloOwner() !== input.userId) return;
    this.end();
    const aborter = new AbortController();
    this.aborter = aborter;
    this.owner = input.userId;
    this.set({ busy: "connecting" });
    try {
      const baseUrl = normalizeOmniRouteUrl(input.baseUrl);
      const name = parseRepositoryName(input.repository);
      const apiKey = input.apiKey.trim();
      const token = input.githubToken.trim();
      if (!apiKey || !token) throw new Error("API-Key und GitHub-Token werden beide gebraucht.");
      if (/[^\x21-\x7e]/.test(apiKey + token))
        throw new Error("API-Key oder GitHub-Token enthält ungültige Zeichen.");
      const omniroute = { baseUrl, apiKey };
      const github = new GitHubRepository(name, token);
      const [models, repo] = await Promise.all([
        listModels(omniroute, fetch, aborter.signal),
        github.open(aborter.signal),
      ]);
      if (aborter.signal.aborted) return;
      this.live = {
        omniroute,
        github,
        workspace: new Workspace(repo, github),
        messages: [{ role: "system", content: systemPrompt(repo.fullName) }],
        reverted: [],
      };
      saveSetup(input.userId, { baseUrl, repository: name });
      this.set({
        busy: null,
        connection: {
          host: new URL(baseUrl).host,
          repository: repo.fullName,
          baseBranch: repo.baseBranch,
          incomplete: repo.incomplete,
          models,
        },
      });
    } catch (error) {
      if (aborter.signal.aborted) return;
      this.set({ busy: null, error: messageOf(error) });
    }
  }

  async run(
    task: string,
    { model, maxSteps, thorough, confirmed, paid, skills }: RunSetup,
    shown = task,
  ): Promise<void> {
    const live = this.live;
    if (!live || this.state.busy || !task.trim()) return;
    if (!this.owner || getAloOwner() !== this.owner) {
      this.end();
      return;
    }
    if (
      !confirmed ||
      !mayUseModel(model, paid) ||
      !this.state.connection?.models.includes(model) ||
      !STEP_LIMITS.some((limit) => limit === maxSteps)
    ) {
      this.set({
        error:
          "Bestätige Modell und Dateifreigabe für diesen Auftrag und wähle ein Modell, das dein Server anbietet.",
      });
      return;
    }
    const aborter = new AbortController();
    this.aborter = aborter;
    const { signal } = aborter;
    const reverted = live.reverted.splice(0);
    const wanted = withSkills(task.trim(), skills);
    live.messages.push({
      role: "user",
      content: reverted.length
        ? `${wanted}\n\n[Der Mensch hat diese Entwürfe verworfen: ${reverted.join(", ")}]`
        : wanted,
    });
    this.log("task", shown.trim());
    this.set({ busy: "running", error: "" });
    try {
      const end = await runAgent({
        messages: live.messages,
        workspace: live.workspace,
        maxSteps,
        signal,
        ask: (messages, abort) =>
          complete(live.omniroute, model, messages, TOOLS, abort, {
            thorough,
            paid,
            onWait: (seconds) => {
              if (this.live === live && !signal.aborted)
                this.log("note", `Der KI-Anbieter ist beschäftigt. Neuer Versuch in ${seconds} s.`);
            },
          }),
        onStep: (label, failed) => {
          if (this.live !== live || signal.aborted) return;
          this.log(failed ? "failed" : "step", label);
          this.refreshChanges(live);
        },
        onText: (text) => {
          if (this.live === live && !signal.aborted) this.log("answer", text);
        },
        onTokens: (tokens) => {
          if (this.live === live && !signal.aborted)
            this.set({ tokens: this.state.tokens + tokens });
        },
      });
      if (this.live === live && !signal.aborted && end === "limit")
        this.log(
          "note",
          `Schrittgrenze erreicht (${maxSteps}). Schreib „mach weiter“, um fortzusetzen.`,
        );
    } catch (error) {
      // After `end()` this session no longer exists, so nothing may be written to it.
      if (this.live !== live) return;
      if (signal.aborted) this.log("note", "Angehalten. Bisherige Entwürfe bleiben erhalten.");
      else this.set({ error: messageOf(error) });
    } finally {
      if (this.live === live) {
        this.refreshChanges(live);
        this.set({ busy: null });
      }
    }
  }

  stop = () => {
    if (this.state.busy === "running") this.aborter?.abort();
  };

  private refreshChanges(live: Live) {
    const changes = live.workspace.changes();
    const same =
      changes.length === this.state.changes.length &&
      changes.every((file, index) => file === this.state.changes[index]);
    if (!same) this.set({ changes, published: false, checks: null });
  }

  revert(path: string) {
    if (!this.live || this.state.busy) return;
    this.live.workspace.revert(path);
    this.live.reverted.push(path);
    this.refreshChanges(this.live);
  }

  /** Called only from the button below the shown changes. */
  async publish(title: string, body: string): Promise<void> {
    const live = this.live;
    if (!live || this.state.busy || !title.trim()) return;
    if (!this.owner || getAloOwner() !== this.owner) {
      this.end();
      return;
    }
    const files = live.workspace.fileChanges();
    if (!files.length) return;
    const aborter = new AbortController();
    this.aborter = aborter;
    this.set({ busy: "publishing", error: "" });
    try {
      let work = this.state.work;
      if (!work || !this.state.published) {
        work = await live.github.commit(
          live.workspace.repo,
          files,
          title.trim(),
          work,
          aborter.signal,
        );
        if (this.live !== live) return;
        this.set({ work, published: true, checks: null });
      }
      if (!work.url) {
        work = await live.github.openPullRequest(
          live.workspace.repo,
          work,
          title.trim(),
          body,
          aborter.signal,
        );
        if (this.live !== live) return;
        this.set({ work });
      }
    } catch (error) {
      if (this.live === live) this.set({ error: messageOf(error) });
    } finally {
      if (this.live === live) this.set({ busy: null });
    }
  }

  /** Asks GitHub once per click how the tests of the published commit went. */
  async check(): Promise<void> {
    const live = this.live;
    const commit = this.state.work?.commit;
    if (!live || !commit || !this.state.published || this.state.busy) return;
    const aborter = new AbortController();
    this.aborter = aborter;
    this.set({ busy: "checking", error: "" });
    try {
      const checks = await live.github.checks(commit, aborter.signal);
      if (this.live === live) this.set({ checks });
    } catch (error) {
      if (this.live !== live) return;
      const denied =
        error instanceof GitHubStatusError && (error.status === 403 || error.status === 404);
      this.set({
        error: denied
          ? "Dein GitHub-Token darf die Testergebnisse nicht lesen. Es braucht zusätzlich „Actions“ (Lesen)."
          : messageOf(error),
      });
    } finally {
      if (this.live === live) this.set({ busy: null });
    }
  }

  /** Hands the failed tests to the agent. The result is a draft again, like every other task. */
  async repair(setup: RunSetup, includeLogs = false): Promise<void> {
    const failed = this.state.checks?.filter(({ state }) => state === "failed") ?? [];
    if (!failed.length) return;
    const report = repairReport(failed, includeLogs);
    const live = this.live;
    if (!live || this.state.busy) return;
    const before = includeLogs ? live.messages.slice() : null;
    try {
      await this.run(
        `Nach deinen Änderungen sind diese Prüfungen auf GitHub fehlgeschlagen. Finde die Ursache und behebe sie. Wenn sie nichts mit deinen Änderungen zu tun hat, sage das, statt etwas anderes umzubauen.\n\n${report}`,
        setup,
        `Fehlgeschlagene Prüfungen beheben: ${failed.map(({ name }) => name).join(", ")}`,
      );
    } finally {
      // Approval applies only to this repair. Keep staged file edits, not a log-bearing transcript
      // that could be forwarded to a different provider on the next task.
      if (before && this.live === live) live.messages.splice(0, live.messages.length, ...before);
    }
  }
}

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "Etwas ist schiefgelaufen.";

export const aloCodeSession = new AloCodeSession();
