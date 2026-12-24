import { useEffect, useRef, useState } from "react";

export function PostfachItemBody({ body }: { body: string }) {
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const paragraph = bodyRef.current;
    if (!paragraph || expanded) return;
    const measure = () => setOverflow(paragraph.scrollHeight > paragraph.clientHeight + 1);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(paragraph);
    return () => observer?.disconnect();
  }, [body, expanded]);

  return (
    <div className="mt-0.5 min-w-0">
      {(overflow || expanded) && (
        <button
          type="button"
          className="min-h-11 rounded-full text-xs font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Meldungsdetails schließen" : "Meldungsdetails öffnen"}
        </button>
      )}
      <p
        ref={bodyRef}
        className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]"
        style={
          expanded
            ? undefined
            : {
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 3,
                overflow: "hidden",
              }
        }
      >
        {body}
      </p>
    </div>
  );
}
