import { matchesWorkspaceTool } from "./workspace-tool-search";
const labels = {
  prompts: "Mira Prompt-Regal",
  inbox: "Sharebox",
  travel: "Offline-Reisemappe",
  board: "Whiteboard",
  shopping: "Einkaufsliste",
  countdown: "Countdown",
  cards: "Lernkarten",
  study: "Lernraum",
  grades: "Notenrechner",
};
export const savedSearchQueryValid = (query) =>
  typeof query === "string" &&
  query.trim().length >= 2 &&
  query.length <= 120 &&
  !/[\x00-\x1f\x7f]/.test(query);
const validOwner = (owner) =>
  typeof owner === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner);
function asText(v, max = 2000) {
  if (typeof v !== "string" || v.length > max) throw Error("Ungültiger Eintrag");
  return v;
}
function projection(kind, r) {
  if (!r || typeof r !== "object") throw Error("Ungültiger Eintrag");
  if (kind === "shopping") return { title: asText(r.name, 80), content: "" };
  if (kind === "countdown") return { title: asText(r.title, 80), content: asText(r.date, 10) };
  if (kind === "cards")
    return {
      title: asText(r.front, 300),
      content: [asText(r.back, 600), asText(r.deck, 80)].join(" "),
    };
  if (kind === "study") return { title: asText(r.title, 160), content: asText(r.deck, 80) };
  if (kind === "grades") return { title: asText(r.subject, 60), content: "" };
  if (["prompts", "inbox", "travel", "board"].includes(kind)) {
    const parts = [asText(r.text)];
    if (kind === "inbox") parts.push(asText(r.tag, 60));
    return { title: asText(r.title, 150), content: parts.join(" ") };
  }
  throw Error("Unbekannte Quelle");
}
export function findSavedRecords(kind, rows, query) {
  if (
    !Object.hasOwn(labels, kind) ||
    !Array.isArray(rows) ||
    rows.length > 50 ||
    !savedSearchQueryValid(query)
  )
    throw Error("Ungültige Quelle");
  return rows.flatMap((r, i) => {
    const { title, content } = projection(kind, r);
    const titleMatch = matchesWorkspaceTool({ id: "", label: title, description: "" }, query);
    const bodyMatch = matchesWorkspaceTool({ id: "", label: title, description: content }, query);
    return titleMatch || bodyMatch
      ? [
          {
            key: kind + "." + i,
            tool: kind,
            source: labels[kind],
            title,
            match: titleMatch ? "Titel" : "Inhalt",
          },
        ]
      : [];
  });
}
/** Explicit local read, only known sources; results contain titles, not record contents or links. */
export async function readSavedSearch(sources, owner, current, query) {
  if (!validOwner(owner) || !current())
    return { status: "stale", hits: [], total: 0, unavailable: 0 };
  if (!savedSearchQueryValid(query))
    return { status: "invalid", hits: [], total: 0, unavailable: 0 };
  const known = Object.keys(labels);
  if (
    !sources ||
    Object.keys(sources).length !== known.length ||
    known.some((k) => typeof sources[k] !== "function")
  )
    return { status: "failed", hits: [], total: 0, unavailable: known.length };
  const found = await Promise.allSettled(
    known.map(async (k) => {
      if (!current()) throw Error("Konto gewechselt");
      const rows = await sources[k](owner, current);
      if (!current()) throw Error("Konto gewechselt");
      return findSavedRecords(k, rows, query);
    }),
  );
  if (!current()) return { status: "stale", hits: [], total: 0, unavailable: 0 };
  const unavailable = found.filter((x) => x.status === "rejected").length;
  const hits = found
    .flatMap((x) => (x.status === "fulfilled" ? x.value : []))
    .sort((a, b) => (a.match === "Titel" ? 0 : 1) - (b.match === "Titel" ? 0 : 1));
  return {
    status: unavailable === known.length ? "failed" : unavailable ? "partial" : "ready",
    hits: hits.slice(0, 12),
    total: hits.length,
    unavailable,
  };
}
