import type { LocalMessage } from "../../lib/local-chat";
import { nexusHue } from "../../lib/nexus-bubbles";
import { plainNexusText } from "../../lib/nexus-text";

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
  if (!original) {
    return <div className="nx-quote">Originalnachricht nicht verfügbar</div>;
  }
  const editedAfterAnswer =
    !!original.edited_at && Date.parse(original.edited_at) > Date.parse(answerCreatedAt);
  return (
    <button
      type="button"
      onClick={() => onOpen(original.id)}
      className="nx-quote"
      style={{ "--nx-hue": nexusHue(original.user_id) } as React.CSSProperties}
    >
      <span className="sr-only">Originalnachricht öffnen: </span>
      <span className="nx-quote-name">
        {author || "Antwort"}
        {editedAfterAnswer && " · Original bearbeitet"}
      </span>
      <span className="nx-quote-text">
        {plainNexusText(original.content) ||
          original.attachment_name ||
          (original.attachment_url === null ? "Nachricht zurückgezogen" : "Anhang")}
      </span>
    </button>
  );
}
