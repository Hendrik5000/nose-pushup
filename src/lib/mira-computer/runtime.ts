export const WORKSPACE = "/workspace";
export const COMPUTER_LIMITS = {
  nodes: 48,
  fileBytes: 16_384,
  totalBytes: 98_304,
  calls: 100,
  readChars: 4_000,
};

type Operation = "pwd" | "list" | "cd" | "mkdir" | "read" | "write" | "rename" | "wc" | "search";
type Node = { kind: "directory" } | { kind: "file"; text: string };
export type ComputerEntry = { path: string; kind: Node["kind"]; bytes: number };
export type ComputerEvent = { operation: Operation; path: string; ok: boolean };
export type ComputerSnapshot = {
  cwd: string;
  entries: ComputerEntry[];
  events: ComputerEvent[];
  calls: number;
  sealed: boolean;
};
export type ComputerResult = { summary: string; output: string };

const keys: Record<Operation, string[]> = {
  pwd: [],
  list: ["path"],
  cd: ["path"],
  mkdir: ["path"],
  read: ["path", "offset", "length"],
  write: ["path", "text", "mode"],
  rename: ["path", "to"],
  wc: ["path"],
  search: ["path", "query"],
};
const bytes = (text: string) => new TextEncoder().encode(text).length;
const parent = (path: string) => path.slice(0, path.lastIndexOf("/"));
const inside = (path: string, dir: string) => path.startsWith(dir + "/");
const forbidden =
  /(?:secret|credential|password|token|keyring|api[-_. ]?key|private[-_. ]?key|^id_rsa)/i;
const credential =
  /-----BEGIN [^-]+PRIVATE KEY-----|(?:sk-|sb_secret_|gh[pousr]_|github_pat_|AIza)[A-Za-z0-9_-]{16,}|(?:api[_ -]?key|password|access[_ -]?token)\s*[:=]\s*["']?[A-Za-z0-9_-]{8,}/i;

export class MiraComputer {
  private nodes = new Map<string, Node>([[WORKSPACE, { kind: "directory" }]]);
  private cwd = WORKSPACE;
  private events: ComputerEvent[] = [];
  private calls = 0;
  private sealed = false;
  private revoked = false;
  private guard: () => boolean;
  private changed: () => void;

  constructor(guard: () => boolean, changed: () => void = () => {}) {
    this.guard = guard;
    this.changed = changed;
  }

  private assertAccess(signal?: AbortSignal) {
    if (this.revoked || !this.guard() || signal?.aborted) {
      throw new Error("Arbeitscomputer nicht mehr verfügbar.");
    }
  }

  snapshot(): ComputerSnapshot {
    this.assertAccess();
    return {
      cwd: this.cwd,
      entries: [...this.nodes]
        .filter(([path]) => path !== WORKSPACE)
        .map(([path, node]) => ({
          path,
          kind: node.kind,
          bytes: node.kind === "file" ? bytes(node.text) : 0,
        }))
        .sort((a, b) => a.path.localeCompare(b.path)),
      events: this.events.map((event) => ({ ...event })),
      calls: this.calls,
      sealed: this.sealed,
    };
  }

  seal() {
    this.sealed = true;
    if (!this.revoked) this.changed();
  }

  revoke() {
    this.revoked = true;
    this.nodes.clear();
    this.events = [];
    this.changed();
  }

  private resolve(raw: unknown) {
    if (typeof raw !== "string" || !raw || raw.length > 240) {
      throw new Error("Ungültiger Dateipfad.");
    }
    const path = raw.startsWith("/") ? raw : this.cwd + "/" + raw;
    if (
      path.length > 240 ||
      (path !== WORKSPACE && !inside(path, WORKSPACE)) ||
      path.split("/").length > 10
    ) {
      throw new Error("Nur /workspace ist verfügbar.");
    }
    const parts = path.slice(WORKSPACE.length).split("/").slice(1);
    if (
      parts.some(
        (part) =>
          !/^[\p{L}\p{N}_-][\p{L}\p{N}_. -]{0,79}$/u.test(part) ||
          forbidden.test(part) ||
          credential.test(part),
      )
    ) {
      throw new Error("Ungültiger oder geschützter Dateipfad.");
    }
    return path;
  }

  private directory(path: string) {
    if (this.nodes.get(path)?.kind !== "directory") throw new Error("Ordner nicht gefunden.");
  }

  private file(path: string) {
    const node = this.nodes.get(path);
    if (node?.kind !== "file") throw new Error("Datei nicht gefunden.");
    return node.text;
  }

  readFile(path: string) {
    this.assertAccess();
    return this.file(this.resolve(path));
  }

  private capacity() {
    if (this.nodes.size >= COMPUTER_LIMITS.nodes + 1) throw new Error("Dateilimit erreicht.");
  }

  run(input: unknown, signal?: AbortSignal): ComputerResult {
    this.assertAccess(signal);
    if (this.sealed) throw new Error("Dieser Arbeitsauftrag ist beendet.");
    if (this.calls >= COMPUTER_LIMITS.calls) throw new Error("Befehlslimit erreicht.");
    this.calls++;
    let op: Operation | undefined;
    let path = WORKSPACE;
    let ok = false;
    try {
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Ungültiger Computer-Aufruf.");
      }
      const args = input as Record<string, unknown>;
      if (typeof args.operation !== "string" || !Object.hasOwn(keys, args.operation)) {
        throw new Error("Befehl nicht erlaubt.");
      }
      op = args.operation as Operation;
      const permitted = keys[op];
      if (Object.keys(args).some((key) => key !== "operation" && !permitted.includes(key))) {
        throw new Error("Unbekannte Befehlsargumente.");
      }
      path =
        op === "pwd" || (op === "list" && args.path === undefined)
          ? this.cwd
          : this.resolve(args.path);
      const output = this.execute(op, path, args);
      ok = true;
      return { summary: op + " " + path, output };
    } finally {
      if (op) this.events.push({ operation: op, path, ok });
      this.changed();
    }
  }

  private execute(op: Operation, path: string, args: Record<string, unknown>): string {
    switch (op) {
      case "pwd":
        return this.cwd;
      case "list": {
        this.directory(path);
        const entries = this.snapshot().entries.filter((entry) => parent(entry.path) === path);
        return JSON.stringify(entries);
      }
      case "cd":
        this.directory(path);
        this.cwd = path;
        return this.cwd;
      case "mkdir":
        if (this.nodes.has(path)) throw new Error("Pfad existiert bereits.");
        this.directory(parent(path));
        this.capacity();
        this.nodes.set(path, { kind: "directory" });
        return "Ordner erstellt: " + path;
      case "read": {
        const text = this.file(path);
        const offset = args.offset === undefined ? 0 : args.offset;
        const length = args.length === undefined ? COMPUTER_LIMITS.readChars : args.length;
        if (
          typeof offset !== "number" ||
          !Number.isSafeInteger(offset) ||
          offset < 0 ||
          offset > text.length ||
          typeof length !== "number" ||
          !Number.isSafeInteger(length) ||
          length < 1 ||
          length > COMPUTER_LIMITS.readChars
        ) {
          throw new Error("Ungültiger Leseabschnitt.");
        }
        const end = Math.min(text.length, offset + length);
        return JSON.stringify({
          text: text.slice(offset, end),
          nextOffset: end < text.length ? end : null,
        });
      }
      case "write": {
        const mode = args.mode ?? "create";
        if (mode !== "create" && mode !== "replace" && mode !== "append") {
          throw new Error("Ungültiger Schreibmodus.");
        }
        if (typeof args.text !== "string" || args.text.length > COMPUTER_LIMITS.fileBytes) {
          throw new Error("Nur begrenzter Text ist erlaubt.");
        }
        const old = this.nodes.get(path);
        if (old?.kind === "directory" || (old && mode === "create")) {
          throw new Error("Pfad existiert bereits.");
        }
        if (!old && mode !== "create") throw new Error("Datei nicht gefunden.");
        this.directory(parent(path));
        if (!old) this.capacity();
        const text = mode === "append" ? this.file(path) + args.text : args.text;
        const binary = Array.from(text).some((char) => {
          const code = char.charCodeAt(0);
          return code < 32 && code !== 9 && code !== 10 && code !== 13;
        });
        if (credential.test(text) || binary) {
          throw new Error("Zugangsdaten oder Binärdaten sind nicht erlaubt.");
        }
        const size = bytes(text);
        const total = this.snapshot().entries.reduce((sum, entry) => sum + entry.bytes, 0);
        const previous = old?.kind === "file" ? bytes(old.text) : 0;
        if (
          size > COMPUTER_LIMITS.fileBytes ||
          total - previous + size > COMPUTER_LIMITS.totalBytes
        ) {
          throw new Error("Speicherlimit erreicht.");
        }
        this.nodes.set(path, { kind: "file", text });
        return "Geschrieben: " + path + " (" + size + " Bytes)";
      }
      case "rename": {
        const to = this.resolve(args.to);
        if (path === WORKSPACE || this.nodes.has(to) || inside(to, path)) {
          throw new Error("Umbenennen nicht erlaubt.");
        }
        if (!this.nodes.has(path)) throw new Error("Pfad nicht gefunden.");
        this.directory(parent(to));
        const affected = [...this.nodes].filter(([key]) => key === path || inside(key, path));
        const targets = affected.map(
          ([key, node]) => [this.resolve(to + key.slice(path.length)), node] as const,
        );
        if (targets.some(([key]) => this.nodes.has(key)))
          throw new Error("Ziel existiert bereits.");
        for (const [key] of affected) this.nodes.delete(key);
        for (const [key, node] of targets) this.nodes.set(key, node);
        if (this.cwd === path || inside(this.cwd, path)) {
          this.cwd = to + this.cwd.slice(path.length);
        }
        return "Verschoben nach " + to;
      }
      case "wc": {
        const text = this.file(path);
        return JSON.stringify({
          bytes: bytes(text),
          lines: text ? text.split(/\r\n|\n|\r/).length : 0,
          words: text.trim() ? text.trim().split(/\s+/).length : 0,
        });
      }
      case "search": {
        if (typeof args.query !== "string" || !args.query || args.query.length > 120) {
          throw new Error("Ungültiger Suchtext.");
        }
        const matches: number[] = [];
        this.file(path)
          .split(/\r\n|\n|\r/)
          .some((line, index) => {
            if (line.includes(args.query as string)) matches.push(index + 1);
            return matches.length >= 100;
          });
        return JSON.stringify({ lines: matches, limited: matches.length === 100 });
      }
    }
  }
}
