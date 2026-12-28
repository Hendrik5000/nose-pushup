import { useId } from "react";
import type { LocalMessage } from "../../lib/local-chat";
import { nexusHue } from "../../lib/nexus-bubbles";

export function NexusReplyPreview({
  original,
  author,
  answerCreatedAt,
  onOpen,
}: {
  original: LocalMessage | null | undefined;
  author?: string;
  answerCreatedAt: string;
  onOpen: (id: string) => void;
}) {
  const labelId = useId();
  const excerptId = useId();
  if (!original) {
    return <div className="nx-quote">Originalnachricht nicht verfügbar</div>;
  }
  const editedAfterAnswer =
    !!original.edited_at && Date.parse(original.edited_at) > Date.parse(answerCreatedAt);
  return (
    <button
      type="button"
      onClick={() => onOpen(original.id)}
      aria-label="Originalnachricht öffnen"
      aria-describedby={`${labelId} ${excerptId}`}
      className="nx-quote"
      style={{ "--nx-hue": nexusHue(original.user_id) } as React.CSSProperties}
    >
      <span id={labelId} className="nx-quote-name">
        {author || "Antwort"}
        {editedAfterAnswer && " · Original bearbeitet"}
      </span>
      <span id={excerptId} className="nx-quote-text">
        {original.content || original.attachment_name || "Anhang"}
      </span>
    </button>
  );
}
