/** Local-only Alo Code draft archive: edited file contents, not credentials or chat history. */
export const MAX_DRAFT_BACKUP_BYTES = 32_000_000;
export const MAX_DRAFT_FILE_CHARS = 400_000;
export const MAX_DRAFT_FILES = 60;

export type DraftBackupFile = {
  path: string;
  sourceSha: string | null;
  mode: "100644" | "100755";
  content: string | null;
};
export type DraftBackup = {
  format: "alo-code-draft-v1";
  repository: string;
  baseBranch: string;
  baseSha: string;
  files: DraftBackupFile[];
};

const isRecord = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const exactly = (x: Record<string, unknown>, keys: string[]) =>
  Object.keys(x).length === keys.length && keys.every((key) => Object.hasOwn(x, key));
const isSha = (x: unknown): x is string =>
  typeof x === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(x);
const simpleText = (x: unknown, limit: number): x is string =>
  typeof x === "string" &&
  x.length > 0 &&
  x.length <= limit &&
  ![...x].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);

const invalid = (): never => {
  throw new Error("Die Datei ist kein gültiger Alo-Code-Entwurf.");
};

/** The archive is an untrusted file. Workspace additionally checks the actual repository, paths and source blobs. */
export function readDraftBackup(value: unknown): DraftBackup {
  if (
    !isRecord(value) ||
    !exactly(value, ["format", "repository", "baseBranch", "baseSha", "files"]) ||
    value.format !== "alo-code-draft-v1" ||
    typeof value.repository !== "string" ||
    !/^[a-z\d][a-z\d-]{0,38}\/[\w.-]{1,100}$/i.test(value.repository) ||
    /\/\.{1,2}$/.test(value.repository) ||
    !simpleText(value.baseBranch, 300) ||
    !isSha(value.baseSha) ||
    !Array.isArray(value.files) ||
    value.files.length === 0 ||
    value.files.length > MAX_DRAFT_FILES
  )
    return invalid();

  const paths = new Set<string>();
  const files: DraftBackupFile[] = [];
  for (const raw of value.files) {
    if (
      !isRecord(raw) ||
      !exactly(raw, ["path", "sourceSha", "mode", "content"]) ||
      !simpleText(raw.path, 400) ||
      paths.has(raw.path.toLowerCase()) ||
      !(raw.sourceSha === null || isSha(raw.sourceSha)) ||
      (raw.mode !== "100644" && raw.mode !== "100755") ||
      !(
        raw.content === null ||
        (typeof raw.content === "string" &&
          raw.content.length <= MAX_DRAFT_FILE_CHARS &&
          !raw.content.includes("\0"))
      ) ||
      (raw.sourceSha === null && (raw.content === null || raw.mode !== "100644"))
    )
      return invalid();
    paths.add(raw.path.toLowerCase());
    files.push({ path: raw.path, sourceSha: raw.sourceSha, mode: raw.mode, content: raw.content });
  }
  return {
    format: "alo-code-draft-v1",
    repository: value.repository,
    baseBranch: value.baseBranch,
    baseSha: value.baseSha,
    files,
  };
}

export function parseDraftBackup(text: string): DraftBackup {
  if (text.length > MAX_DRAFT_BACKUP_BYTES || new Blob([text]).size > MAX_DRAFT_BACKUP_BYTES)
    throw new Error("Die Entwurfsdatei ist zu groß.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return invalid();
  }
  return readDraftBackup(data);
}
