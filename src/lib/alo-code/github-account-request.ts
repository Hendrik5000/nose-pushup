import { parseRepositoryName } from "./github";
import { isSecretPath } from "./workspace";

export type SavedGitHubConnection = {
  repository: string;
  connectionId: string;
  updatedAt: string;
};
export const githubAccountRepo = (value: unknown) => {
  if (typeof value !== "string") throw new Error("Ungültiges Repository.");
  const name = parseRepositoryName(value);
  if (name !== value) throw new Error("Ein Repository muss als name/repository vorliegen.");
  return name.toLowerCase();
};
/** Same predicate on the form, server and vault. Other token types stay tab-only. */
export function isGitHubAccountToken(value: unknown): value is string {
  return typeof value === "string" && /^github_pat_[A-Za-z0-9_]{20,250}$/.test(value);
}

export function githubAccountToken(value: unknown): string {
  if (!isGitHubAccountToken(value))
    throw new Error("Für den Kontozugriff ist ein Fine-grained GitHub-Token erforderlich.");
  return value;
}
export type SaveGitHubConnectionFailure =
  | "token-type"
  | "status-unavailable"
  | "connection-changed"
  | "github-verification"
  | "vault-write"
  | "request-failed";

export type SaveGitHubConnectionResult = string | { reason: SaveGitHubConnectionFailure };

/** Only fixed messages cross the trust boundary; never render a remote error or token. */
export function githubAccountSaveWarning(reason: unknown): string {
  const hint =
    reason === "token-type"
      ? "Für die Kontospeicherung brauchst du ein Fine-grained GitHub-Token (github_pat_…). Erstelle eines bei GitHub, wähle nur dieses Repository aus und verbinde es erneut."
      : reason === "status-unavailable"
        ? "Der sichere Kontospeicher konnte nicht erreicht werden. Verbinde das Repository später erneut."
        : reason === "connection-changed"
          ? "Der gespeicherte Zugang hat sich inzwischen geändert. Lade Alo neu und verbinde das Repository erneut."
          : reason === "github-verification"
            ? "GitHub hat die serverseitige Prüfung des Zugangs nicht bestätigt. Prüfe Token, Berechtigung und Repository."
            : reason === "vault-write"
              ? "Der sichere Kontospeicher hat das Speichern nicht bestätigt. Verbinde das Repository später erneut."
              : "Der sichere Kontospeicher hat die Anfrage nicht bestätigt. Verbinde das Repository später erneut.";
  return "Verbunden, aber der GitHub-Zugang ist nur in diesem Tab aktiv. " + hint;
}

const sha = (v: unknown) => typeof v === "string" && /^[a-f0-9]{40}$/i.test(v);
const branch = (v: unknown) =>
  typeof v === "string" && /^alo-code\/[a-z0-9-]{1,40}-[a-f0-9]{8}$/.test(v);
function record(value: unknown, keys: string[]) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => !keys.includes(k))
  )
    throw new Error("Ungültige GitHub-Anfrage.");
  return value as Record<string, unknown>;
}
const str = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;
const bad = () => {
  throw new Error("Diese GitHub-Anfrage ist für Alo Code nicht erlaubt.");
};
const safeFile = (v: unknown) =>
  typeof v === "string" &&
  v.length <= 300 &&
  v.length > 0 &&
  !v.includes("\\") &&
  ![...v].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) &&
  !v.split("/").some((part) => !part || part === "." || part === "..") &&
  !isSecretPath(v) &&
  !/^\.github\/(workflows|actions)\//i.test(v);
const hashPattern = "[a-fA-F0-9]{40}";

/** Reconstruct a narrowly scoped HTTPS request. Never accept hosts, headers or URLs from a caller. */
export function scopedGitHubRequest(
  repository: string,
  method: unknown,
  path: unknown,
  body: unknown,
) {
  const name = githubAccountRepo(repository);
  if (
    typeof path !== "string" ||
    path.length > 1200 ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[#\\\s]/.test(path) ||
    /%(?:2f|5c|00|2e)/i.test(path.split("?")[0])
  )
    return bad();
  const url = new URL(path, "https://api.github.com");
  if (url.origin !== "https://api.github.com" || path !== url.pathname + url.search) return bad();
  if (method === "GET") {
    if (body !== undefined) return bad();
    if (url.pathname === "/search/code") {
      const q = url.searchParams.get("q");
      if (
        url.searchParams.size !== 2 ||
        url.searchParams.get("per_page") !== "40" ||
        !q?.endsWith(" repo:" + name)
      )
        return bad();
      const phrase = q.slice(0, -(" repo:" + name).length);
      if (!/^"[^"\\\r\n]{1,120}"$/.test(phrase)) return bad();
      return { path: url.pathname + url.search, method, body: undefined };
    }
  }
  const prefix = "/repos/" + name;
  if (url.pathname !== prefix && !url.pathname.startsWith(prefix + "/")) return bad();
  const tail = url.pathname.slice(prefix.length),
    query = url.search;
  if (method === "GET") {
    const simple =
      !query &&
      (tail === "" ||
        /^\/commits\/(?:[A-Za-z0-9_.%~-]+\/)*[A-Za-z0-9_.%~-]+$/.test(tail) ||
        new RegExp("^/git/(?:commits|blobs)/" + hashPattern + "$").test(tail) ||
        /^\/actions\/jobs\/\d+\/logs$/.test(tail));
    const tree =
      new RegExp("^/git/trees/" + hashPattern + "$").test(tail) && query === "?recursive=1";
    const runs =
      tail === "/actions/runs" &&
      url.searchParams.size === 2 &&
      url.searchParams.get("per_page") === "30" &&
      sha(url.searchParams.get("head_sha"));
    const jobs = /^\/actions\/runs\/\d+\/jobs$/.test(tail) && query === "?per_page=100";
    if (!simple && !tree && !runs && !jobs) return bad();
    return { path: url.pathname + url.search, method, body: undefined };
  }
  if (
    query ||
    (method !== "POST" && method !== "PATCH") ||
    JSON.stringify(body ?? null).length > 2_000_000
  )
    return bad();
  if (method === "POST" && tail === "/git/trees") {
    const b = record(body, ["base_tree", "tree"]);
    if (!sha(b.base_tree) || !Array.isArray(b.tree) || b.tree.length < 1 || b.tree.length > 100)
      return bad();
    const seen = new Set<string>();
    for (const raw of b.tree) {
      const f = record(raw, ["path", "mode", "type", "content", "sha"]);
      if (
        !safeFile(f.path) ||
        seen.has(String(f.path).toLowerCase()) ||
        f.type !== "blob" ||
        !["100644", "100755"].includes(String(f.mode)) ||
        !(
          (f.sha === null && f.content === undefined) ||
          (f.sha === undefined && typeof f.content === "string" && f.content.length <= 400_000)
        )
      )
        return bad();
      seen.add(String(f.path).toLowerCase());
    }
  } else if (method === "POST" && tail === "/git/commits") {
    const b = record(body, ["message", "tree", "parents"]);
    if (
      !str(b.message, 500) ||
      !sha(b.tree) ||
      !Array.isArray(b.parents) ||
      b.parents.length !== 1 ||
      !sha(b.parents[0])
    )
      return bad();
  } else if (method === "POST" && tail === "/git/refs") {
    const b = record(body, ["ref", "sha"]);
    if (
      typeof b.ref !== "string" ||
      !b.ref.startsWith("refs/heads/") ||
      !branch(b.ref.slice(11)) ||
      !sha(b.sha)
    )
      return bad();
  } else if (method === "PATCH" && tail.startsWith("/git/refs/heads/")) {
    const b = record(body, ["sha", "force"]);
    if (!branch(tail.slice("/git/refs/heads/".length)) || b.force !== false || !sha(b.sha))
      return bad();
  } else if (method === "POST" && tail === "/pulls") {
    const b = record(body, ["title", "body", "head", "base"]);
    if (
      !str(b.title, 500) ||
      typeof b.body !== "string" ||
      b.body.length > 40_000 ||
      !branch(b.head) ||
      !str(b.base, 200) ||
      b.head === b.base ||
      !/^[A-Za-z0-9_./-]+$/.test(String(b.base))
    )
      return bad();
  } else return bad();
  return { path: url.pathname, method, body };
}
