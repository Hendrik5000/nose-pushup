import type { FileChange, RepoFile, Repository } from "./github";
import {
  MAX_DRAFT_FILE_CHARS,
  MAX_DRAFT_FILES,
  readDraftBackup,
  type DraftBackup,
} from "./draft-backup";

/** Files whose contents must never be sent to a model. */
const SECRET_FILE =
  /^(\.env(\..*)?|\.npmrc|\.netrc|\.pypirc|\.git-credentials|id_(rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts|credentials(\..*)?|secrets?(\.(json|ya?ml|toml|txt|env))?|service[-_]?account.*\.json|.*\.(pem|key|p12|pfx|jks|keystore|asc|cer|crt))$/i;
const EXAMPLE_FILE = /^\.env\.(example|sample|template)$/i;
const SECRET_FOLDER = /^(\.git|\.ssh|\.aws|\.gnupg)$/i;
const MAX_CONTENT = MAX_DRAFT_FILE_CHARS;
const MAX_CHANGED_FILES = MAX_DRAFT_FILES;
const MAX_SEARCHED_FILES = 150;
const MAX_FOUND_LINES = 120;
const PARALLEL_READS = 8;
/** Never worth a request when looking for text. */
const NOT_TEXT =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|pdf|zip|gz|tgz|7z|rar|mp[34]|m4a|wav|ogg|webm|mov|woff2?|ttf|otf|eot|glb|gltf|wasm|bin|exe|dll|so|jar|apk|aab|lockb)$/i;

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

export type FoundLines = { lines: string[]; total: number; searched: number; skipped: number };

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

  /** The resulting text of changed files only, plus the original trusted blob IDs. */
  draftBackup(): DraftBackup {
    if (this.repo.incomplete) throw new Error("Das Repository-Verzeichnis ist unvollständig.");
    return readDraftBackup({
      format: "alo-code-draft-v1",
      repository: this.repo.fullName,
      baseBranch: this.repo.baseBranch,
      baseSha: this.repo.baseSha,
      files: this.changes().map(({ path, mode, after }) => ({
        path,
        sourceSha: this.files.get(path)?.sha ?? null,
        mode,
        content: after,
      })),
    });
  }

  /** Verify every file against the connected repository before changing the current draft. */
  async restoreDraftBackup(input: unknown, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    if (this.staged.size)
      throw new Error("Es gibt bereits Entwürfe. Sichere oder verwerfe sie zuerst.");
    if (this.repo.incomplete) throw new Error("Das Repository-Verzeichnis ist unvollständig.");
    const backup = readDraftBackup(input);
    if (
      backup.repository.toLowerCase() !== this.repo.fullName.toLowerCase() ||
      backup.baseBranch !== this.repo.baseBranch
    )
      throw new Error("Der Entwurf gehört zu einem anderen Repository oder Branch.");

    // A newer base is safe only when every touched original blob/mode is unchanged.
    for (const file of backup.files) {
      if (
        normalizePath(file.path) !== file.path ||
        isSecretPath(file.path) ||
        isProtectedFromWriting(file.path)
      )
        throw new Error("Der Entwurf enthält einen nicht erlaubten Dateipfad.");
      const source = this.files.get(file.path);
      if ((source?.sha ?? null) !== file.sourceSha || (source?.mode ?? "100644") !== file.mode)
        throw new Error(
          "Mindestens eine Ausgangsdatei hat sich geändert. Entwurf nicht übernommen.",
        );
    }

    // Work on an isolated workspace. If any path, read, size or content fails, nothing is staged.
    const copy = new Workspace(this.repo, this.source);
    const ordered = [...backup.files].sort(
      (a, b) => Number(b.content === null) - Number(a.content === null),
    );
    for (const file of ordered) {
      signal?.throwIfAborted();
      await copy.write(file.path, file.content, signal);
    }
    signal?.throwIfAborted();
    if (copy.staged.size !== backup.files.length || this.staged.size)
      throw new Error("Der Entwurf ist nicht vollständig anwendbar.");
    for (const [path, content] of copy.originals) this.originals.set(path, content);
    for (const [path, file] of copy.staged) this.staged.set(path, file);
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

  /**
   * Lines with this exact text. In a folder every file is read, so the result is complete and
   * includes the drafts. Without a folder GitHub's index names the files first.
   */
  async find(phrase: string, folder: string, signal?: AbortSignal): Promise<FoundLines> {
    if (!phrase.trim()) throw new Error("phrase ist leer.");
    const visible = this.paths();
    let candidates: string[];
    if (folder) candidates = visible.filter((path) => path.startsWith(`${folder}/`));
    else {
      // GitHub's own hits first, so files that happen to be open cannot crowd them out.
      const named = new Set(await this.source.search(phrase, signal));
      const known = new Set([...this.staged.keys(), ...this.originals.keys()]);
      candidates = [
        ...visible.filter((path) => named.has(path)),
        ...visible.filter((path) => known.has(path) && !named.has(path)),
      ];
    }
    candidates = candidates.filter((path) => !NOT_TEXT.test(path));
    const searched = candidates.slice(0, MAX_SEARCHED_FILES);
    const perFile = new Map<string, string[]>();
    const unread: string[] = [];
    const queue = [...searched];
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL_READS, queue.length) }, async () => {
        for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
          signal?.throwIfAborted();
          try {
            const lines = (await this.read(path, signal))
              .split("\n")
              .flatMap((line, index) =>
                line.includes(phrase) ? [`${path}:${index + 1}: ${line.trim().slice(0, 200)}`] : [],
              );
            if (lines.length) perFile.set(path, lines);
          } catch (error) {
            if (signal?.aborted) throw error;
            unread.push(path);
          }
        }
      }),
    );
    const lines = searched.flatMap((path) => perFile.get(path) ?? []);
    return {
      lines: lines.slice(0, MAX_FOUND_LINES),
      total: lines.length,
      searched: searched.length - unread.length,
      skipped: candidates.length - searched.length + unread.length,
    };
  }
}
