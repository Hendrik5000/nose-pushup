// Device-only, owner-scoped prompt templates. No API or cloud traffic.
export const PROMPT_LIMIT = 2000;
export const PROMPT_COUNT = 25;
const KEY_LIMIT = 10000;
const idValid = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const titleValid = (v) =>
  typeof v === "string" && v.length <= 150 && !!v && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);
export const promptValid = (v) =>
  typeof v === "string" && v.length <= PROMPT_LIMIT && !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(v);
export function validPrompts(rows) {
  return (
    Array.isArray(rows) &&
    rows.length <= PROMPT_COUNT &&
    rows.every(
      (row) =>
        row &&
        Object.keys(row).length === 4 &&
        idValid(row.id) &&
        idValid(row.version) &&
        titleValid(row.title) &&
        promptValid(row.text),
    ) &&
    new Set(rows.map((row) => row.id)).size === rows.length &&
    JSON.stringify(rows).length <= KEY_LIMIT
  );
}
export function changePrompt(rows, entry, replacementVersion, remove = false) {
  if (
    !validPrompts(rows) ||
    !entry ||
    !idValid(entry.id) ||
    !idValid(replacementVersion) ||
    !titleValid(entry.title) ||
    !promptValid(entry.text)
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
        },
        ...rows.filter((row) => row.id !== entry.id),
      ];
  if (!validPrompts(next)) throw Error("Gerätespeicher erreicht: maximal 25 kurze Vorlagen.");
  return next;
}
export function createPromptShelf(storage, kind = "prompts") {
  if (kind !== "prompts" && kind !== "travel") throw Error("Unbekanntes Werkzeug.");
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
    if (!validPrompts(rows)) throw Error("Gerätedaten nicht lesbar.");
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
  return {
    read(owner, current) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        return rows;
      });
    },
    change(owner, current, entry, version, remove = false) {
      const storageKey = key(owner);
      return serialize(storageKey, async () => {
        ensure(current);
        const rows = await get(storageKey);
        ensure(current);
        const next = changePrompt(rows, entry, version, remove);
        ensure(current);
        await storage.setItemAsync(storageKey, JSON.stringify(next));
        ensure(current);
        return next;
      });
    },
  };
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
