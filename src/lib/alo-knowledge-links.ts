import { getAloOwner, getAloOwnerEpoch, readRecords, putAlo, type AloRecord } from "./alo-store";
export const MAX_KNOWLEDGE_LINKS = 16;
export function readKnowledgeIds(value: unknown): string[] {
  return Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (id): id is string => typeof id === "string" && id.length > 0 && id.length <= 160,
          ),
        ),
      ].slice(0, MAX_KNOWLEDGE_LINKS)
    : [];
}
export function knowledgeCandidates(rows: readonly AloRecord[], sourceId: string) {
  return rows.filter(
    (row) => row.kind === "capture" && !row.deleted && !row.conflict && row.id !== sourceId,
  );
}
export function knowledgeLinks(rows: readonly AloRecord[], sourceId: string) {
  const source = rows.find(
    (row) => row.kind === "capture" && !row.deleted && !row.conflict && row.id === sourceId,
  );
  if (!source) return { outgoing: [], incoming: [], missing: 0 };
  const ids = readKnowledgeIds(source.body.relatedCaptureIds).filter((id) => id !== sourceId);
  const candidates = knowledgeCandidates(rows, sourceId);
  const outgoing = ids.flatMap((id) => {
    const target = candidates.find((row) => row.id === id);
    return target ? [target] : [];
  });
  const incoming = candidates.filter((row) =>
    readKnowledgeIds(row.body.relatedCaptureIds).includes(sourceId),
  );
  return { outgoing, incoming, missing: ids.length - outgoing.length };
}
export function changeKnowledgeLink(
  userId: string,
  epoch: number,
  sourceId: string,
  targetId: string,
  add: boolean,
) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch || sourceId === targetId)
    throw Error("Konto oder Auswahl nicht gültig.");
  const rows = readRecords(userId);
  const source = rows.find(
    (row) => row.id === sourceId && row.kind === "capture" && !row.deleted && !row.conflict,
  );
  if (!source) throw Error("Ablage nicht vorhanden.");
  const ids = readKnowledgeIds(source.body.relatedCaptureIds).filter((id) => id !== sourceId);
  if (add) {
    if (ids.includes(targetId)) return;
    if (
      ids.length >= MAX_KNOWLEDGE_LINKS ||
      !knowledgeCandidates(rows, sourceId).some((row) => row.id === targetId)
    )
      throw Error("Verknüpfung nicht verfügbar.");
  }
  putAlo(
    "capture",
    {
      ...source.body,
      relatedCaptureIds: add ? [...ids, targetId] : ids.filter((id) => id !== targetId),
    },
    source.id,
    userId,
  );
}
export function clearUnavailableKnowledgeLinks(userId: string, epoch: number, sourceId: string) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt.");
  const rows = readRecords(userId);
  const source = rows.find(
    (row) => row.id === sourceId && row.kind === "capture" && !row.deleted && !row.conflict,
  );
  if (!source) throw Error("Ablage nicht vorhanden.");
  // Prune only explicit tombstones; missing, not-yet-synced or conflicting references stay.
  const deleted = new Set(
    rows.filter((row) => row.kind === "capture" && row.deleted).map((row) => row.id),
  );
  const ids = readKnowledgeIds(source.body.relatedCaptureIds).filter(
    (id) => id !== sourceId && !deleted.has(id),
  );
  putAlo("capture", { ...source.body, relatedCaptureIds: ids }, source.id, userId);
}
