import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";

export const studios = {
  check: ["Verbindungs-Check", "Nexus und Mira · Mikrofon, Ton und Netz"],
  pdf: ["PDF-Studio", "PDF verbinden, drehen und sortieren"],
  image: ["Bildwerkstatt", "Zuschneiden, skalieren und exportieren"],
  inbox: ["Sharebox", "Text, Links und Dateien zuordnen"],
  qr: ["QR und Barcode", "Code erstellen oder aus Bild lesen"],
  study: ["Lernraum", "Lernkarten, Aufgaben und Fokuszeit"],
  prompts: ["Mira Prompt-Regal", "Private Vorlagen zum Bearbeiten"],
  recipes: ["Kochbuch", "Portionen und Einkaufsliste"],
  board: ["Whiteboard", "Skizzen und Textnotizen"],
  travel: ["Offline-Reisemappe", "Buchungen, Dateien und Checklisten"],
  score: ["Spielabend", "Punktetafel für die eigene Runde"],
  clip: ["Zwischenablage", "Eingefügten Text formatieren"],
} as const;
export type Tool = keyof typeof studios;
export const isStudio = (id: unknown): id is Tool =>
  typeof id === "string" && Object.hasOwn(studios, id);
/** Size and paper of a drawing. */
export const SKETCH = { width: 900, height: 600, paper: "#121212" };
export type Entry = {
  id: string;
  title: string;
  text: string;
  file?: File;
  version: string;
  tag?: string;
};
export type Scope = { owner: string; epoch: number };
export function checkScope(s: Scope) {
  if (!s.owner || getAloOwner() !== s.owner || getAloOwnerEpoch() !== s.epoch)
    throw Error("Konto gewechselt.");
}
export function entryKey(s: Scope, tool: Tool) {
  return scopedStorageKey("alo-studio-1-" + tool, s.owner);
}
export function changeEntries(rows: Entry[], entry: Entry, remove = false) {
  const index = rows.findIndex((x) => x.id === entry.id);
  if (index < 0 ? entry.version || remove : rows[index].version !== entry.version)
    throw Error("In einem anderen Tab geändert. Bitte neu laden.");
  if (remove) return rows.filter((x) => x.id !== entry.id);
  if (
    !entry.title.trim() ||
    entry.title.length > 200 ||
    entry.text.length > 50000 ||
    (entry.file?.size ?? 0) > 10000000
  )
    throw Error("Titel, Text oder Dateigröße prüfen (max. 10 MB).");
  const updated = { ...entry, version: crypto.randomUUID() };
  return [updated, ...rows.filter((x) => x.id !== entry.id)];
}
// Read, compare and write under the same IndexedDB transaction. No network sync.
export async function entries(
  s: Scope,
  tool: Tool,
  write?: Entry,
  remove = false,
): Promise<Entry[]> {
  checkScope(s);
  const key = entryKey(s, tool);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("alo-private-tools-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("items");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(Error("Lokaler Speicher nicht verfügbar."));
  });
  try {
    checkScope(s);
    return await new Promise<Entry[]>((resolve, reject) => {
      const tx = db.transaction("items", write ? "readwrite" : "readonly"),
        store = tx.objectStore("items"),
        read = store.get(key);
      let next: Entry[] = [];
      tx.oncomplete = () => {
        try {
          checkScope(s);
          resolve(next);
        } catch (e) {
          reject(e);
        }
      };
      tx.onabort = () => reject(Error("Lokale Daten konnten nicht gespeichert werden."));
      read.onsuccess = () => {
        try {
          checkScope(s);
          const rows: Entry[] = read.result ?? [];
          if (
            !Array.isArray(rows) ||
            rows.some(
              (r) =>
                typeof r?.id !== "string" ||
                typeof r.title !== "string" ||
                typeof r.text !== "string" ||
                typeof r.version !== "string",
            )
          )
            throw Error("Daten nicht lesbar.");
          next = write ? changeEntries(rows, write, remove) : rows;
          if (write) store.put(next, key);
        } catch (e) {
          tx.abort();
          reject(e);
        }
      };
    });
  } finally {
    db.close();
  }
}
export const newItem = (title: string, text = "", file?: File): Entry => ({
  id: crypto.randomUUID(),
  title,
  text,
  file,
  version: "",
});
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
/** The largest part in the middle of a picture with this shape; 0 keeps the whole picture. */
export function cropTo(ratio: number, width: number, height: number) {
  if (!ratio) return [0, 0, width, height];
  const w = Math.max(1, Math.min(width, Math.round(height * ratio)));
  const h = Math.max(1, Math.min(height, Math.round(width / ratio)));
  return [Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h];
}
export function ingredients(raw: string, from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < 1 ||
    from > 100 ||
    to > 100
  )
    throw Error("1 bis 100 Portionen wählen.");
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line.replace(/^(\d+(?:[.,]\d+)?)(?=\s)/, (n) =>
        ((Number(n.replace(",", ".")) * to) / from).toLocaleString("de-DE", {
          maximumFractionDigits: 3,
        }),
      ),
    );
  if (!lines.length || lines.length > 20 || lines.some((l) => l.length > 120))
    throw Error("1 bis 20 Zutaten mit maximal 120 Zeichen angeben.");
  return lines;
}
export function scoreboard(names: string[], rounds: number[][]) {
  if (
    names.length < 2 ||
    names.length > 12 ||
    names.some((n) => !n.trim() || n.length > 40) ||
    new Set(names.map((n) => n.trim().toLowerCase())).size !== names.length
  )
    throw Error("2 bis 12 verschiedene Namen eingeben.");
  if (
    rounds.some(
      (r) =>
        r.length !== names.length || r.some((n) => !Number.isInteger(n) || Math.abs(n) > 99999),
    )
  )
    throw Error("Ganze Punkte von −99999 bis 99999 eingeben.");
  return names
    .map((name, i) => ({ name, total: rounds.reduce((sum, r) => sum + r[i], 0) }))
    .sort((a, b) => b.total - a.total);
}
