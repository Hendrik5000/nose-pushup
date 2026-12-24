import { useId } from "react";
import type { LocalMessage } from "../../lib/local-chat";

const twoLines = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  overflow: "hidden",
  overflowWrap: "anywhere",
  whiteSpace: "pre-wrap",
} as const;

export function NexusReplyPreview({
  original,
  answerCreatedAt,
  onOpen,
}: {
  original: LocalMessage | null | undefined;
  answerCreatedAt: string;
  onOpen: (id: string) => void;
}) {
  const labelId = useId();
  const excerptId = useId();
  if (!original) {
    return (
      <div className="mb-1.5 rounded-lg bg-background/20 px-2 py-1 text-xs">
        Originalnachricht nicht verfügbar
      </div>
    );
  }
  const editedAfterAnswer =
    !!original.edited_at && Date.parse(original.edited_at) > Date.parse(answerCreatedAt);
  return (
    <button
      type="button"
      onClick={() => onOpen(original.id)}
      aria-label="Originalnachricht öffnen"
      aria-describedby={`${labelId} ${excerptId}`}
      className="mb-1.5 block w-full min-w-0 rounded-lg border-l-2 border-current/30 bg-background/20 px-2 py-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span id={labelId} className="block font-medium">
        Antwort{editedAfterAnswer && " · Original bearbeitet"}
      </span>
      <span id={excerptId} style={twoLines}>
        {original.content || original.attachment_name || "Anhang"}
      </span>
    </button>
  );
}
