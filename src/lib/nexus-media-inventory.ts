export type NexusMediaTarget = { kind: "room" | "dm"; id: string };
export type NexusMediaMessage = {
  id: string;
  user_id: string;
  room_id: string | null;
  conversation_id: string | null;
  attachment_url?: string | null;
  attachment_size?: number | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  created_at: string;
};
export type NexusMediaEntry = {
  id: string;
  name: string;
  kind: "Bild" | "Video" | "Audio" | "Datei";
  bytes: number | null;
  own: boolean;
  createdAt: string;
  references: number;
};
export type NexusMediaInventory = {
  entries: NexusMediaEntry[];
  distinctFiles: number;
  knownBytes: number | null;
  unknownFiles: number;
};
export type NexusMediaFilter = "all" | "sent" | "received";
export type NexusMediaSizeFilter = "all" | "large" | "unknown";
export const NEXUS_LARGE_MEDIA_BYTES = 1 * 1024 ** 2;

function kindOf(value: unknown): NexusMediaEntry["kind"] {
  if (typeof value !== "string") return "Datei";
  if (value.startsWith("image/")) return "Bild";
  if (value.startsWith("video/")) return "Video";
  if (value.startsWith("audio/")) return "Audio";
  return "Datei";
}
function displayName(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  // The attachment display name is optional, never substitute its private storage path.
  const name = value
    .split(/[\\/]/)
    .at(-1)
    ?.replace(/\p{Cc}/gu, " ")
    .trim();
  return name ? Array.from(name).slice(0, 120).join("") : fallback;
}
function validBytes(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}
function belongs(message: NexusMediaMessage, target: NexusMediaTarget): boolean {
  return target.kind === "room"
    ? message.room_id === target.id && message.conversation_id === null
    : message.conversation_id === target.id && message.room_id === null;
}

/** Only already-loaded messages from the explicit active chat. No network or storage reads. */
export function buildNexusMediaInventory(
  messages: readonly NexusMediaMessage[],
  owner: string,
  target: NexusMediaTarget,
): NexusMediaInventory {
  const entries: NexusMediaEntry[] = [];
  const uniqueIds = new Set<string>();
  const files = new Map<string, { bytes: number | null; entries: NexusMediaEntry[] }>();
  if (!owner || !target.id) return { entries, distinctFiles: 0, knownBytes: 0, unknownFiles: 0 };
  for (const m of messages) {
    if (!belongs(m, target) || !m.id || uniqueIds.has(m.id)) continue;
    if (typeof m.attachment_url !== "string" || !m.attachment_url.trim()) continue;
    const kind = kindOf(m.attachment_type);
    const bytes = validBytes(m.attachment_size);
    uniqueIds.add(m.id);
    // Deduplicate only the total, not the links to the original message references.
    const path = m.attachment_url;
    const file = files.get(path) ?? { bytes, entries: [] };
    if (file.bytes !== bytes) file.bytes = null;
    const entry: NexusMediaEntry = {
      id: m.id,
      name: displayName(m.attachment_name, kind),
      bytes,
      kind,
      own: m.user_id === owner,
      createdAt: m.created_at,
      references: 1,
    };
    file.entries.push(entry);
    files.set(path, file);
    entries.push(entry);
  }
  let knownBytes: number | null = 0;
  let unknownFiles = 0;
  for (const file of files.values()) {
    const size = file.bytes;
    for (const entry of file.entries) {
      entry.references = file.entries.length;
      entry.bytes = size;
    }
    if (size === null) unknownFiles++;
    else if (knownBytes !== null) {
      const total: number = knownBytes + size;
      knownBytes = Number.isSafeInteger(total) ? total : null;
    }
  }
  return { entries, distinctFiles: files.size, knownBytes, unknownFiles };
}

function fold(value: string) {
  return value
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}
function stamp(value: string) {
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : -1;
}

export function filterNexusMedia(
  entries: readonly NexusMediaEntry[],
  filter: NexusMediaFilter,
  query: string,
  sizeFilter: NexusMediaSizeFilter = "all",
): NexusMediaEntry[] {
  const terms = fold(query.slice(0, 120)).trim().split(/\s+/).filter(Boolean);
  return entries
    .filter((entry) => {
      if (filter === "sent" && !entry.own) return false;
      if (filter === "received" && entry.own) return false;
      if (sizeFilter === "large" && (entry.bytes === null || entry.bytes < NEXUS_LARGE_MEDIA_BYTES))
        return false;
      if (sizeFilter === "unknown" && entry.bytes !== null) return false;
      const haystack = fold(`${entry.name} ${entry.kind}`);
      return terms.every((term) => haystack.includes(term));
    })
    .sort((a, b) => {
      const size = (b.bytes ?? -1) - (a.bytes ?? -1);
      return size || stamp(b.createdAt) - stamp(a.createdAt) || a.id.localeCompare(b.id);
    });
}

export function formatNexusMediaBytes(bytes: number | null): string {
  if (bytes === null || !Number.isSafeInteger(bytes) || bytes < 0) return "Größe unbekannt";
  if (bytes < 1024) return `${bytes} B`;
  const unit = bytes < 1024 ** 2 ? "KiB" : bytes < 1024 ** 3 ? "MiB" : "GiB";
  const divisor = unit === "KiB" ? 1024 : unit === "MiB" ? 1024 ** 2 : 1024 ** 3;
  return `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(bytes / divisor)} ${unit}`;
}
