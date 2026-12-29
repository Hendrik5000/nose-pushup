import type { FileChange, RepoFile, Repository } from "./github";

/** Files whose contents must never be sent to a model. */
const SECRET_FILE =
  /^(\.env(\..*)?|\.npmrc|\.netrc|\.pypirc|\.git-credentials|id_(rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|credentials(\..*)?|secrets?(\.(json|ya?ml|toml|txt|env))?|service[-_]?account.*\.json|.*\.(pem|key|p12|pfx|jks|keystore|asc|cer|crt))$/i;
const EXAMPLE_FILE = /^\.env\.(example|sample|template)$/i;
const SECRET_FOLDER = /^(\.git|\.ssh|\.aws|\.gnupg)$/i;
const MAX_CONTENT = 400_000;
const MAX_CHANGED_FILES = 60;

export function normalizePath(input: unknown): string {
  if (typeof input !== "string") throw new Error("path fehlt.");
  const path = input.trim().replace(/^\.\//, "");
  const parts = path.split("/");
  if (
    !path ||
    path.length > 400 ||
    path.includes("\\") ||
    [...path].some((char) => char.charCodeAt(0) < 32) ||
    parts.some((part) => !part || part === "." || part === "..")
  )
    throw new Error("Ungültiger Pfad. Pfade sind relativ zum Repository.");
  return path;
}

export function isSecretPath(path: string): boolean {
  const parts = path.split("/");
  const name = parts[parts.length - 1] ?? "";
  return (
    (SECRET_FILE.test(name) && !EXAMPLE_FILE.test(name)) ||
    parts.some((part) => SECRET_FOLDER.test(part))
  );
}

/** Workflows run with the repository's own secrets, so the agent may read but not write them. */
const isProtectedFromWriting = (path: string) => /^\.github\/(workflows|actions)\//i.test(path);

export type StagedFile = {
  path: string;
  mode: string;
  /** `null`: the file does not exist on that side. */
  before: string | null;
  after: string | null;
};

type Reader = {
  read: (file: RepoFile, signal?: AbortSignal) => Promise<string>;
  search: (text: string, signal?: AbortSignal) => Promise<string[]>;
};

/** The repository as the agent sees it: the pinned base plus changes that exist only in this tab. */
export class Workspace {
  private readonly files: Map<string, RepoFile>;
  private readonly originals = new Map<string, string>();
  private readonly staged = new Map<string, StagedFile>();

  constructor(
    readonly repo: Repository,
    private readonly source: Reader,
  ) {
    this.files = new Map(repo.files.map((file) => [file.path, file]));
  }

  paths(): string[] {
    const paths = new Set(this.files.keys());
    for (const file of this.staged.values())
      if (file.after === null) paths.delete(file.path);
      else paths.add(file.path);
    return [...paths].filter((path) => !isSecretPath(path)).sort();
  }

  changes(): StagedFile[] {
    return [...this.staged.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  fileChanges(): FileChange[] {
    return this.changes().map(({ path, mode, after }) => ({ path, mode, content: after }));
  }

  async read(path: string, signal?: AbortSignal): Promise<string> {
    if (isSecretPath(path)) throw new Error("Diese Datei kann Zugangsdaten enthalten: gesperrt.");
    const staged = this.staged.get(path);
    if (staged) {
      if (staged.after === null) throw new Error("Datei wurde in dieser Sitzung gelöscht.");
      return staged.after;
    }
    return this.original(path, signal);
  }

  private async original(path: string, signal?: AbortSignal): Promise<string> {
    const known = this.originals.get(path);
    if (known !== undefined) return known;
    const file = this.files.get(path);
    if (!file) throw new Error("Datei nicht gefunden.");
    const content = await this.source.read(file, signal);
    this.originals.set(path, content);
    return content;
  }

  async write(path: string, after: string | null, signal?: AbortSignal): Promise<void> {
    if (isSecretPath(path)) throw new Error("Diese Datei kann Zugangsdaten enthalten: gesperrt.");
    if (isProtectedFromWriting(path))
      throw new Error("GitHub-Workflows darf nur der Mensch ändern.");
    if (after !== null && after.length > MAX_CONTENT) throw new Error("Inhalt ist zu groß.");
    const exists = this.files.has(path);
    if (!exists) this.assertFreePath(path);
    const before = exists ? await this.original(path, signal) : null;
    if (after === null && !exists && !this.staged.has(path))
      throw new Error("Datei nicht gefunden.");
    if (after === before) {
      this.staged.delete(path);
      return;
    }
    if (!this.staged.has(path) && this.staged.size >= MAX_CHANGED_FILES)
      throw new Error(`Höchstens ${MAX_CHANGED_FILES} geänderte Dateien pro Sitzung.`);
    this.staged.set(path, { path, mode: this.files.get(path)?.mode ?? "100644", before, after });
  }

  private assertFreePath(path: string) {
    // Case-only twins break checkouts on Windows and macOS.
    const lower = path.toLowerCase();
    for (const other of this.paths()) {
      if (other === path) continue;
      const known = other.toLowerCase();
      if (known === lower) throw new Error(`Es gibt bereits ${other}.`);
      if (known.startsWith(`${lower}/`) || lower.startsWith(`${known}/`))
        throw new Error(`Pfad passt nicht zu ${other}.`);
    }
  }

  revert(path: string) {
    this.staged.delete(path);
  }

  search(text: string, signal?: AbortSignal): Promise<string[]> {
    return this.source.search(text, signal);
  }

  /** Files whose contents are already here, for exact line matches without another request. */
  loaded(): Array<[string, string]> {
    const contents = new Map(this.originals);
    for (const file of this.staged.values())
      if (file.after === null) contents.delete(file.path);
      else contents.set(file.path, file.after);
    return [...contents];
  }
}
