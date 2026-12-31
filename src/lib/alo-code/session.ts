import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { readAccountPreference, saveAccountPreference } from "@/lib/account-preferences-sync";
import { validCodeRepository } from "@/lib/alo-code-repository-preference";
import { setModeWorking } from "@/lib/mira-modes";
import { keepWork, workMemory } from "@/lib/work-memory";
import { allowedSteps, askMiraModel, miraModelChoices } from "@/lib/mira-model";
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
  type Completion,
  type OmniRouteConnection,
} from "./omniroute";
import { withSkills } from "./skills";
import { Workspace, type StagedFile } from "./workspace";
import type { DraftBackup } from "./draft-backup";
import {
  accountRepository,
  forgetConnection,
  rememberConnection,
  savedConnection,
} from "./github-account-client";
import {
  githubAccountSaveWarning,
  isGitHubAccountToken,
  type SavedGitHubConnection,
} from "./github-account-request";

export const STEP_LIMITS = [10, 25, 50] as const;
export const DEFAULT_MODEL = FREE_CODE_MODEL;

/** Where the thinking happens: with Mira's normal models or on the person's own server. */
export type AiSource = "mira" | "omniroute";

export type LogEntry = {
  id: number;
  kind: "task" | "answer" | "step" | "failed" | "note";
  text: string;
  /** When it happened. */
  at: number;
};
export type AloCodeState = {
  connection: null | {
    ai: AiSource;
    /** Only with OmniRoute. */
    host: string;
    repository: string;
    baseBranch: string;
    incomplete: boolean;
    /** What OmniRoute offers. Mira's models depend on her settings and may change meanwhile. */
    models: string[];
  };
  accountAvailable: boolean;
  accountConnection: SavedGitHubConnection | null;
  /** A failed read-only connection can be explicitly retried without another token. */
  accountRetry: "status" | "repository" | null;
  busy: null | "connecting" | "running" | "publishing" | "checking" | "restoring";
  log: LogEntry[];
  changes: StagedFile[];
  /** The current changes are already on the branch. */
  published: boolean;
  work: PublishedWork | null;
  /** What GitHub Actions said about the published commit, after a click. */
  checks: CheckedJob[] | null;
  tokens: number;
  /** Requests of the current or last task, and the most it may use. */
  requests: number;
  limit: number;
  error: string;
  /** Only work interruption, not connection/publish/check errors. In-memory for this visit. */
  interruption: "error" | "limit" | "stopped" | "repair" | null;
};
export type AloCodeSetup = {
  ai: AiSource;
  baseUrl: string;
  repository: string;
  model: string;
  maxSteps: number;
  /** More thinking per step: slower, and usually more expensive. */
  thorough: boolean;
};

const EMPTY: AloCodeState = {
  connection: null,
  accountAvailable: false,
  accountConnection: null,
  accountRetry: null,
  busy: null,
  log: [],
  changes: [],
  published: false,
  work: null,
  checks: null,
  tokens: 0,
  requests: 0,
  limit: 0,
  error: "",
  interruption: null,
};
const setupKey = (userId: string) => `alo-code-setup:${userId}`;

/** Choice, address, repository and model only. Keys are never written to browser storage. */
export function readSetup(userId: string): AloCodeSetup {
  const setup: AloCodeSetup = {
    ai: "mira",
    baseUrl: "http://localhost:20128",
    repository: "",
    model: DEFAULT_MODEL,
    maxSteps: 25,
    thorough: false,
  };
  if (getAloOwner() !== userId) return setup;
  try {
    const saved = JSON.parse(localStorage.getItem(setupKey(userId)) ?? "{}") as Record<
      string,
      unknown
    > | null;
    for (const key of ["baseUrl"] as const) {
      const value = saved?.[key];
      if (typeof value === "string" && value) setup[key] = value;
    }
    // Whoever connected a server before there was a choice keeps it.
    if (saved?.ai === "omniroute" || (saved?.baseUrl && !saved.ai)) setup.ai = "omniroute";
    const steps = STEP_LIMITS.find((limit) => limit === saved?.maxSteps);
    if (steps) setup.maxSteps = steps;
    setup.thorough = saved?.thorough === true;
  } catch {
    // Without storage the form simply starts with its defaults.
  }
  const repository = readAccountPreference(userId, "alo-code-repository");
  if (validCodeRepository(repository)) setup.repository = repository;
  return setup;
}

export function saveSetup(userId: string, change: Partial<AloCodeSetup>): void {
  if (getAloOwner() !== userId) return;
  if (change.repository !== undefined) {
    if (!validCodeRepository(change.repository)) return;
    saveAccountPreference(userId, "alo-code-repository", change.repository);
  }
  try {
    localStorage.setItem(setupKey(userId), JSON.stringify({ ...readSetup(userId), ...change }));
  } catch {
    // Only a convenience for the next visit.
  }
}

type Live = {
  /** Null while Mira's normal models do the thinking. */
  omniroute: OmniRouteConnection | null;
  github: GitHubRepository;
  workspace: Workspace;
  messages: ChatMessage[];
  reverted: string[];
};

/** One task. Both consents count for exactly this one and are never remembered. */
export type RunSetup = Pick<AloCodeSetup, "model" | "maxSteps" | "thorough"> & {
  /** Files may go to the chosen AI provider. */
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
  private autoAttempt: { userId: string; epoch: number } | null = null;
  private readonly listeners = new Set<() => void>();

  constructor() {
    subscribeAloOwner(() => {
      // Session invalidation is also an account boundary, even if the ID is unchanged.
      this.autoAttempt = null;
      if (this.owner) this.end();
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
    setModeWorking("code", this.state.busy === "running");
    this.tellPlace(this.state.connection?.repository ?? "");
    for (const listener of this.listeners) listener();
  }

  /** The settings name the repository without loading any of this. */
  private tellPlace(place: string) {
    if (this.owner && workMemory(this.owner, "code").place !== place)
      keepWork(this.owner, "code", { place });
  }

  private log(kind: LogEntry["kind"], text: string) {
    this.set({
      log: [...this.state.log, { id: this.nextId++, kind, text, at: Date.now() }],
    });
  }

  /** Forgets keys, repository contents and unpublished changes. */
  end = () => {
    this.aborter?.abort();
    this.aborter = null;
    this.live = null;
    this.tellPlace("");
    this.owner = null;
    this.set(EMPTY);
  };

  /** One automatic attempt per authenticated tab/epoch. No model or GitHub write is requested. */
  async autoConnect(userId: string, retry = false): Promise<void> {
    const epoch = getAloOwnerEpoch();
    if (
      !userId ||
      getAloOwner() !== userId ||
      this.state.busy ||
      this.live ||
      (retry
        ? !this.state.accountRetry || this.owner !== userId
        : this.autoAttempt?.userId === userId && this.autoAttempt.epoch === epoch)
    )
      return;
    this.autoAttempt = { userId, epoch };
    this.owner = userId;
    const aborter = new AbortController();
    this.aborter = aborter;
    const current = () =>
      this.owner === userId &&
      getAloOwner() === userId &&
      getAloOwnerEpoch() === epoch &&
      !aborter.signal.aborted;
    this.set({ busy: "connecting", error: "", accountRetry: null });
    let openingRepository = false;
    try {
      const status = await savedConnection(
        userId,
        AbortSignal.any([aborter.signal, AbortSignal.timeout(5000)]),
      );

      if (!current()) return;
      this.set({
        accountAvailable: status.available,
        accountConnection: status.connection,
        accountRetry: status.available ? null : "status",
      });
      const saved = status.connection;
      const selection = readSetup(userId);
      // OmniRoute still needs an independently supplied key. Don't change a chosen provider.
      if (!status.available || !saved || selection.ai !== "mira") return;
      if (selection.repository && selection.repository.toLowerCase() !== saved.repository) {
        this.set({
          error:
            "Deine gespeicherte Kontoauswahl und der GitHub-Zugang unterscheiden sich. Verbinde das gewünschte Repository erneut.",
        });
        return;
      }
      openingRepository = true;
      const github = accountRepository(userId, saved);
      const repo = await github.open(aborter.signal);
      if (!current()) return;
      if (repo.fullName.toLowerCase() !== saved.repository)
        throw new Error("Das gespeicherte Repository hat sich geändert.");
      this.live = {
        omniroute: null,
        github,
        workspace: new Workspace(repo, github),
        messages: [{ role: "system", content: systemPrompt(repo.fullName) }],
        reverted: [],
      };
      this.set({
        connection: {
          ai: "mira",
          host: "",
          repository: repo.fullName,
          baseBranch: repo.baseBranch,
          incomplete: repo.incomplete,
          models: [],
        },
      });
    } catch (error) {
      if (current())
        this.set(
          openingRepository
            ? { error: messageOf(error), accountRetry: "repository" }
            : { accountAvailable: false, accountRetry: "status" },
        );
    } finally {
      if (current()) this.set({ busy: null });
    }
  }

  /** Explicit retry, never a new consent or a change to the stored token. */
  retrySavedConnection(userId: string) {
    return this.autoConnect(userId, true);
  }

  /** Explicitly remove the stored access; signing out merely drops this tab's session. */
  async forgetSaved(userId: string): Promise<boolean> {
    const saved = this.state.accountConnection;
    if (!saved || this.state.busy || getAloOwner() !== userId || this.owner !== userId)
      return false;
    const epoch = getAloOwnerEpoch(),
      aborter = new AbortController();
    this.aborter = aborter;
    const current = () =>
      this.owner === userId &&
      getAloOwner() === userId &&
      getAloOwnerEpoch() === epoch &&
      !aborter.signal.aborted;
    this.set({ busy: "connecting", error: "" });
    try {
      if (!(await forgetConnection(userId, saved.connectionId, aborter.signal)))
        throw new Error("Der GitHub-Zugang hat sich inzwischen geändert.");
      if (!current()) return false;
      this.set({ accountConnection: null, accountRetry: null });
      return true;
    } catch (error) {
      if (current()) this.set({ error: messageOf(error) });
      return false;
    } finally {
      if (current()) this.set({ busy: null });
    }
  }

  async disconnect(userId: string): Promise<void> {
    if (getAloOwner() !== userId || this.owner !== userId || this.state.busy) return;
    const available = this.state.accountAvailable;
    if (this.state.accountConnection && !(await this.forgetSaved(userId))) return;
    if (this.owner !== userId || getAloOwner() !== userId) return;
    this.end();
    this.set({ accountAvailable: available });
  }

  async connect(input: {
    userId: string;
    ai: AiSource;
    baseUrl: string;
    apiKey: string;
    repository: string;
    githubToken: string;
    remember?: boolean;
  }): Promise<void> {
    if (this.state.busy || !input.userId || getAloOwner() !== input.userId) return;
    const previousAccount = this.state.accountConnection;
    const accountAvailable = this.state.accountAvailable;
    this.end();
    const aborter = new AbortController();
    const epoch = getAloOwnerEpoch();
    this.autoAttempt = { userId: input.userId, epoch };
    this.aborter = aborter;
    this.owner = input.userId;
    this.set({
      busy: "connecting",
      accountAvailable,
      accountConnection: previousAccount,
    });
    try {
      const own = input.ai === "omniroute";
      const baseUrl = own ? normalizeOmniRouteUrl(input.baseUrl) : "";
      const name = parseRepositoryName(input.repository);
      const apiKey = own ? input.apiKey.trim() : "";
      const token = input.githubToken.trim();
      if (!token) throw new Error("Das GitHub-Token fehlt.");
      if (own && !apiKey) throw new Error("API-Key und GitHub-Token werden beide gebraucht.");
      if (/[^\x21-\x7e]/.test(apiKey + token))
        throw new Error("API-Key oder GitHub-Token enthält ungültige Zeichen.");
      const omniroute = own ? { baseUrl, apiKey } : null;
      let github = new GitHubRepository(name, token);
      const [models, repo] = await Promise.all([
        omniroute ? listModels(omniroute, fetch, aborter.signal) : [],
        github.open(aborter.signal),
      ]);
      if (aborter.signal.aborted || getAloOwner() !== input.userId || getAloOwnerEpoch() !== epoch)
        return;
      let accountConnection = previousAccount;
      let warning = "";
      if (input.remember && !own) {
        if (!isGitHubAccountToken(token)) {
          warning = githubAccountSaveWarning("token-type");
        } else if (!accountAvailable) {
          warning = githubAccountSaveWarning("status-unavailable");
        } else {
          try {
            const result = await rememberConnection(
              input.userId,
              repo.fullName.toLowerCase(),
              token,
              previousAccount?.connectionId ?? null,
              aborter.signal,
            );
            if (
              aborter.signal.aborted ||
              getAloOwner() !== input.userId ||
              getAloOwnerEpoch() !== epoch
            )
              return;
            if (typeof result === "string") {
              accountConnection = {
                repository: repo.fullName.toLowerCase(),
                connectionId: result,
                updatedAt: new Date().toISOString(),
              };
              github = accountRepository(input.userId, accountConnection);
            } else {
              warning = githubAccountSaveWarning(result?.reason);
            }
          } catch {
            if (
              aborter.signal.aborted ||
              getAloOwner() !== input.userId ||
              getAloOwnerEpoch() !== epoch
            )
              return;
            warning = githubAccountSaveWarning("request-failed");
          }
        }
      }
      this.live = {
        omniroute,
        github,
        workspace: new Workspace(repo, github),
        messages: [{ role: "system", content: systemPrompt(repo.fullName) }],
        reverted: [],
      };
      saveSetup(input.userId, {
        ai: input.ai,
        repository: repo.fullName,
        ...(own ? { baseUrl } : {}),
      });
      this.set({
        busy: null,
        accountConnection,
        error: warning,
        connection: {
          ai: input.ai,
          host: own ? new URL(baseUrl).host : "",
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
    const { omniroute } = live;
    const userId = this.owner;
    // Asked again here, because an access may have been removed since the page was drawn.
    const choice = omniroute ? undefined : miraModelChoices(userId).find(({ id }) => id === model);
    const usable = omniroute
      ? mayUseModel(model, paid) && this.state.connection?.models.includes(model)
      : choice && (paid || !choice.paid);
    if (!confirmed || !usable || !STEP_LIMITS.some((limit) => limit === maxSteps)) {
      this.set({
        error:
          "Bestätige Modell und Dateifreigabe für diesen Auftrag und wähle ein verfügbares Modell.",
      });
      return;
    }
    const steps = allowedSteps(choice, maxSteps);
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
    this.set({
      busy: "running",
      requests: 0,
      limit: steps,
      error: "",
      interruption: null,
    });
    const onWait = (seconds: number) => {
      if (this.live === live && !signal.aborted)
        this.log("note", `Der KI-Anbieter ist beschäftigt. Neuer Versuch in ${seconds} s.`);
    };
    const ask = (messages: ChatMessage[], abort: AbortSignal): Promise<Completion> => {
      if (this.live === live && !abort.aborted) this.set({ requests: this.state.requests + 1 });
      if (choice)
        return askMiraModel({
          userId,
          purpose: "code",
          choice,
          messages,
          signal: abort,
          onWait,
        });
      if (!omniroute) throw new Error("Es ist kein Modell verbunden.");
      return complete(omniroute, model, messages, TOOLS, abort, {
        thorough,
        paid,
        onWait,
      });
    };
    try {
      const end = await runAgent({
        messages: live.messages,
        workspace: live.workspace,
        maxSteps: steps,
        signal,
        ask,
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
      if (this.live === live && !signal.aborted && end === "limit") {
        this.set({ interruption: "limit" });
        this.log("note", `Schrittgrenze erreicht (${steps}). Bisherige Entwürfe bleiben erhalten.`);
      }
    } catch (error) {
      // After `end()` this session no longer exists, so nothing may be written to it.
      if (this.live !== live) return;
      if (signal.aborted) {
        this.set({ interruption: "stopped" });
        this.log("note", "Angehalten. Bisherige Entwürfe bleiben erhalten.");
      } else this.set({ error: messageOf(error), interruption: "error" });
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

  /** Explicit local download only; no tokens, conversation or provider configuration. */
  draftBackup(userId: string): DraftBackup {
    if (!this.live || this.state.busy || this.owner !== userId || getAloOwner() !== userId)
      throw new Error("Der Entwurf ist gerade nicht verfügbar.");
    return this.live.workspace.draftBackup();
  }

  /** Restores reviewed file edits into memory, never publishes or asks a model. */
  async restoreDraftBackup(userId: string, input: unknown): Promise<boolean> {
    const live = this.live;
    if (
      !live ||
      this.state.busy ||
      this.state.changes.length ||
      this.state.work ||
      this.owner !== userId ||
      getAloOwner() !== userId
    )
      return false;
    const aborter = new AbortController();
    const epoch = getAloOwnerEpoch();
    this.aborter = aborter;
    const current = () =>
      this.live === live &&
      !aborter.signal.aborted &&
      this.owner === userId &&
      getAloOwner() === userId &&
      getAloOwnerEpoch() === epoch;
    this.set({ busy: "restoring", error: "" });
    try {
      await live.workspace.restoreDraftBackup(input, aborter.signal);
      if (!current()) return false;
      this.log("task", "Lokalen Entwurf wiederhergestellt");
      this.log("note", "Nur Dateientwürfe übernommen. Kein KI-Aufruf und kein Pull Request.");
      this.set({ interruption: null });
      this.refreshChanges(live);
      return true;
    } catch (error) {
      if (current()) this.set({ error: messageOf(error) });
      return false;
    } finally {
      if (current()) this.set({ busy: null });
    }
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
      if (before && this.live === live) {
        live.messages.splice(0, live.messages.length, ...before);
        // Log-bearing repair context was intentionally dropped. A generic resume must not
        // pretend that the repair transcript is still available or resend it implicitly.
        if (this.state.interruption) this.set({ interruption: "repair" });
      }
    }
  }
}

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "Etwas ist schiefgelaufen.";

export const aloCodeSession = new AloCodeSession();
