// Device-only, owner- and tool-scoped text notebooks. No API or cloud traffic.
import { validShortcutPayload } from "./native-shortcut-definition.js";
export const PROMPT_LIMIT = 2000;
export const PROMPT_COUNT = 25;
const KEY_LIMIT = 10000;
const shelfKind = new WeakMap();
const idValid = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const titleValid = (v) =>
  typeof v === "string" && v.length <= 150 && !!v && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);
export const promptValid = (v) =>
  typeof v === "string" && v.length <= PROMPT_LIMIT && !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(v);
const validKind = (kind) =>
  kind === "prompts" || kind === "travel" || kind === "inbox" || kind === "shortcuts";
const validTag = (tag) =>
  typeof tag === "string" && tag.length <= 60 && tag === tag.trim() && !/[\x00-\x1f\x7f]/.test(tag);
const hasTag = (kind) => kind === "inbox" || kind === "shortcuts";
const validKindEntry = (row, kind) =>
  kind === "inbox" ? validTag(row.tag) : kind === "shortcuts" ? validShortcutPayload(row) : true;
export function validPrompts(rows, kind = "prompts") {
  return (
    validKind(kind) &&
    Array.isArray(rows) &&
    rows.length <= PROMPT_COUNT &&
    rows.every(
      (row) =>
        row &&
        Object.keys(row).length === (hasTag(kind) ? 5 : 4) &&
        validKindEntry(row, kind) &&
        idValid(row.id) &&
        idValid(row.version) &&
        titleValid(row.title) &&
        promptValid(row.text),
    ) &&
    new Set(rows.map((row) => row.id)).size === rows.length &&
    JSON.stringify(rows).length <= KEY_LIMIT
  );
}
export function changePrompt(rows, entry, replacementVersion, remove = false, kind = "prompts") {
  if (
    !validPrompts(rows, kind) ||
    !entry ||
    !idValid(entry.id) ||
    !idValid(replacementVersion) ||
    !titleValid(entry.title) ||
    !promptValid(entry.text) ||
    !validKindEntry(entry, kind)
  )
    throw Error("Titel oder Prompt prüfen.");
  const found = rows.find((row) => row.id === entry.id);
  if (found ? found.version !== entry.version : entry.version !== "" || remove)
    throw Error("Vorlage wurde inzwischen geändert. Bitte neu öffnen.");
  if (found?.version === replacementVersion) throw Error("Neue Version erforderlich.");
  const next = remove
    ? rows.filter((row) => row.id !== entry.id)
    : [
        {
          id: entry.id,
          version: replacementVersion,
          title: entry.title,
          text: entry.text,
          ...(hasTag(kind) ? { tag: entry.tag } : {}),
        },
        ...rows.filter((row) => row.id !== entry.id),
      ];
  if (!validPrompts(next, kind)) throw Error("Gerätespeicher erreicht: maximal 25 kurze Vorlagen.");
  return next;
}
export function createPromptShelf(storage, kind = "prompts") {
  if (!validKind(kind)) throw Error("Unbekanntes Werkzeug.");
  const queues = new Map();
  function key(owner) {
    if (typeof owner !== "string" || !/^[\w.-]{1,80}$/.test(owner))
      throw Error("Ungültiges Konto.");
    return "tools." + kind + "." + owner;
  }
  function ensure(current) {
    if (!current()) throw Error("Konto oder Werkzeug gewechselt.");
  }
  async function get(storageKey) {
    const raw = await storage.getItemAsync(storageKey);
    if (raw !== null && (typeof raw !== "string" || raw.length > KEY_LIMIT))
      throw Error("Gerätedaten nicht lesbar.");
    const rows = raw === null ? [] : JSON.parse(raw);
    if (!validPrompts(rows, kind)) throw Error("Gerätedaten nicht lesbar.");
    return rows;
  }
  function serialize(storageKey, job) {
    const next = (queues.get(storageKey) || Promise.resolve()).catch(() => {}).then(job);
    queues.set(storageKey, next);
    const clear = () => {
      if (queues.get(storageKey) === next) queues.delete(storageKey);
    };
    void next.then(clear, clear);
    return next;
  }
  const shelf = {
    read(owner, current) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        return rows;
      });
    },
    copyToTravel(owner, current, entry, id, version, travel) {
      if (kind !== "inbox" || shelfKind.get(travel) !== "travel")
        throw Error("Falsches Quell- oder Zielwerkzeug.");
      if (
        !entry ||
        !idValid(entry.id) ||
        !idValid(entry.version) ||
        !idValid(id) ||
        !idValid(version)
      )
        throw Error("Ungültige Kopie.");

      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const found = (await get(storageKey)).find((row) => row.id === entry.id);
        ensure(current);
        if (!found || found.version !== entry.version)
          throw Error("Eintrag wurde inzwischen geändert. Bitte neu öffnen.");
        await travel.change(
          owner,
          current,
          { id, version: "", title: found.title, text: found.text },
          version,
        );
        ensure(current);
      });
    },
    change(owner, current, entry, version, remove = false) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        const next = changePrompt(rows, entry, version, remove, kind);
        ensure(current);
        await storage.setItemAsync(storageKey, JSON.stringify(next));
        ensure(current);
        return next;
      });
    },
  };
  shelfKind.set(shelf, kind);
  return shelf;
}
/** Explicit handoff only. Never send or replace the existing Mira draft. */
export function preparePromptMiraDraft(source, target, text, draft, busy) {
  if (
    !source ||
    !target ||
    source.owner !== target.owner ||
    source.epoch !== target.epoch ||
    !source.current() ||
    !target.current()
  )
    return { status: "stale" };
  if (busy) return { status: "busy" };
  if (!promptValid(text) || !text.trim() || typeof draft !== "string") return { status: "invalid" };
  const next = draft ? draft + "\n" + text : text;
  if (next.length > 6000) return { status: "too-long" };
  return { status: "ready", draft: next };
}

// Copy only an existing exact revision from the current inbox, after an explicit user action.
// No URI opens, external handoffs, file reads, network or deletion of the source.
export function copyInboxTravel(inbox, travel, owner, current, entry, id, version) {
  return inbox.copyToTravel(owner, current, entry, id, version, travel);
}
