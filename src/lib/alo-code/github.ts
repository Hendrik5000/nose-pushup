/**
 * Direct connection from this browser to api.github.com with the user's own token.
 * Only the one repository the user entered is ever addressed.
 */
export type RepoFile = { path: string; size: number; sha: string; mode: string };
export type Repository = {
  fullName: string;
  baseBranch: string;
  baseSha: string;
  files: RepoFile[];
  /** GitHub leaves files out of the list for very large repositories. */
  incomplete: boolean;
};
export type FileChange = { path: string; mode: string; content: string | null };
export type PublishedWork = { branch: string; commit: string; url: string | null };

const API = "https://api.github.com";
const MAX_FILE_BYTES = 400_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function field(value: unknown, ...keys: string[]): string {
  let current: unknown = value;
  for (const key of keys) current = isRecord(current) ? current[key] : undefined;
  if (typeof current !== "string" || !current)
    throw new Error("Die Antwort von GitHub war unlesbar.");
  return current;
}

/** Accepts `name/repo` or a github.com link. */
export function parseRepositoryName(input: string): string {
  const name = input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "");
  if (!/^[a-z\d][a-z\d-]{0,38}\/[\w.-]{1,100}$/i.test(name) || /\/\.{1,2}$/.test(name))
    throw new Error("Gib das Repository als name/repository oder als GitHub-Link an.");
  return name;
}

export class GitHubStatusError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class GitHubRepository {
  constructor(
    private readonly name: string,
    private readonly token: string,
    private readonly fetcher: typeof fetch = (...args) => fetch(...args),
  ) {}

  private async call(
    path: string,
    {
      method = "GET",
      body,
      signal,
    }: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  ): Promise<unknown> {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(30_000);
    let response: Response;
    try {
      response = await this.fetcher(`${API}${path}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error("GitHub ist gerade nicht erreichbar.");
    }
    signal?.throwIfAborted();
    if (!response.ok) {
      const limited =
        response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0";
      const message = limited
        ? "GitHub nimmt gerade keine weiteren Anfragen an. Warte kurz und versuche es erneut."
        : response.status === 401
          ? "GitHub hat das Zugriffstoken abgelehnt."
          : response.status === 403
            ? "Dem GitHub-Token fehlt eine Berechtigung für dieses Repository."
            : response.status === 404
              ? "GitHub findet das nicht, oder das Token hat keinen Zugriff darauf."
              : response.status === 409
                ? "Das Repository ist leer oder wurde gerade geändert."
                : `GitHub meldet Fehler ${response.status}.`;
      throw new GitHubStatusError(message, response.status);
    }
    const result = (await response.json()) as unknown;
    signal?.throwIfAborted();
    return result;
  }

  async open(signal?: AbortSignal): Promise<Repository> {
    const info = await this.call(`/repos/${this.name}`, { signal });
    const baseBranch = field(info, "default_branch");
    const head = await this.call(
      `/repos/${this.name}/commits/${baseBranch.split("/").map(encodeURIComponent).join("/")}`,
      { signal },
    );
    const baseSha = field(head, "sha");
    const tree = await this.call(`/repos/${this.name}/git/trees/${baseSha}?recursive=1`, {
      signal,
    });
    if (!isRecord(tree) || !Array.isArray(tree.tree))
      throw new Error("Die Antwort von GitHub war unlesbar.");
    const files = tree.tree.flatMap((entry): RepoFile[] =>
      isRecord(entry) &&
      entry.type === "blob" &&
      // Symbolic links could point anywhere, so only regular files count.
      (entry.mode === "100644" || entry.mode === "100755") &&
      typeof entry.path === "string" &&
      typeof entry.sha === "string"
        ? [
            {
              path: entry.path,
              sha: entry.sha,
              mode: entry.mode,
              size: typeof entry.size === "number" ? entry.size : 0,
            },
          ]
        : [],
    );
    return {
      fullName: field(info, "full_name"),
      baseBranch,
      baseSha,
      files,
      incomplete: tree.truncated === true,
    };
  }

  async read(file: RepoFile, signal?: AbortSignal): Promise<string> {
    if (file.size > MAX_FILE_BYTES) throw new Error("Datei ist zu groß.");
    const blob = await this.call(`/repos/${this.name}/git/blobs/${file.sha}`, { signal });
    const encoded = isRecord(blob) && typeof blob.content === "string" ? blob.content : null;
    if (encoded === null) throw new Error("Die Antwort von GitHub war unlesbar.");
    const bytes = Uint8Array.from(atob(encoded.replace(/\s/g, "")), (char) => char.charCodeAt(0));
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      if (text.includes("\0")) throw new Error("binary");
      return text;
    } catch {
      throw new Error("Datei enthält keinen lesbaren Text.");
    }
  }

  /** GitHub searches the default branch, a few times per minute. */
  async search(text: string, signal?: AbortSignal): Promise<string[]> {
    // Quoted, so the model cannot add qualifiers that reach another repository.
    const phrase = text.replace(/["\\]/g, " ").trim().slice(0, 120);
    if (!phrase) return [];
    const query = encodeURIComponent(`"${phrase}" repo:${this.name}`);
    const body = await this.call(`/search/code?per_page=40&q=${query}`, { signal });
    const items = isRecord(body) && Array.isArray(body.items) ? body.items : [];
    return items.flatMap((item) =>
      isRecord(item) &&
      typeof item.path === "string" &&
      isRecord(item.repository) &&
      String(item.repository.full_name).toLowerCase() === this.name.toLowerCase()
        ? [item.path]
        : [],
    );
  }

  /**
   * Puts all changes as one commit on a separate branch. The base branch is never written.
   * `previous` continues the branch of the same session instead of opening another one.
   */
  async commit(
    repo: Repository,
    changes: FileChange[],
    title: string,
    previous: PublishedWork | null,
    signal?: AbortSignal,
  ): Promise<PublishedWork> {
    const base = await this.call(`/repos/${this.name}/git/commits/${repo.baseSha}`, { signal });
    const tree = await this.call(`/repos/${this.name}/git/trees`, {
      method: "POST",
      signal,
      body: {
        base_tree: field(base, "tree", "sha"),
        tree: changes.map(({ path, mode, content }) => ({
          path,
          mode,
          type: "blob",
          ...(content === null ? { sha: null } : { content }),
        })),
      },
    });
    const commit = field(
      await this.call(`/repos/${this.name}/git/commits`, {
        method: "POST",
        signal,
        body: {
          message: title,
          tree: field(tree, "sha"),
          parents: [previous?.commit ?? repo.baseSha],
        },
      }),
      "sha",
    );
    if (previous) {
      try {
        await this.call(`/repos/${this.name}/git/refs/heads/${previous.branch}`, {
          method: "PATCH",
          signal,
          body: { sha: commit, force: false },
        });
      } catch (error) {
        if (error instanceof GitHubStatusError && error.status === 422)
          throw new Error(
            `Der Branch ${previous.branch} wurde inzwischen woanders geändert oder gelöscht. Starte dafür eine neue Sitzung.`,
          );
        throw error;
      }
      return { ...previous, commit };
    }
    const branch = `alo-code/${slug(title)}-${crypto.randomUUID().slice(0, 8)}`;
    await this.call(`/repos/${this.name}/git/refs`, {
      method: "POST",
      signal,
      body: { ref: `refs/heads/${branch}`, sha: commit },
    });
    return { branch, commit, url: null };
  }

  async openPullRequest(
    repo: Repository,
    work: PublishedWork,
    title: string,
    body: string,
    signal?: AbortSignal,
  ): Promise<PublishedWork> {
    const pull = await this.call(`/repos/${this.name}/pulls`, {
      method: "POST",
      signal,
      body: { title, body, head: work.branch, base: repo.baseBranch },
    });
    const url = field(pull, "html_url");
    if (!url.startsWith("https://github.com/"))
      throw new Error("Die Antwort von GitHub war unlesbar.");
    return { ...work, url };
  }
}

function slug(title: string): string {
  const text = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return text || "aenderung";
}
