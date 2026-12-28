import { useEffect, useRef, useState } from "react";

export function PostfachItemTitle({ title }: { title: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const heading = headingRef.current;
    if (!heading || expanded) return;
    const measure = () => setOverflow(heading.scrollHeight > heading.clientHeight + 1);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(heading);
    return () => observer?.disconnect();
  }, [expanded, title]);

  return (
    <div className="min-w-0 flex-1">
      <h3
        ref={headingRef}
        className="min-w-0 text-sm font-semibold hyphens-auto [overflow-wrap:anywhere]"
        style={
          expanded
            ? undefined
            : {
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 2,
                overflow: "hidden",
              }
        }
      >
        {title}
      </h3>
      {(overflow || expanded) && (
        <button
          type="button"
          className="mt-1 min-h-11 rounded-full text-xs text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Titel einklappen" : "Titel vollständig anzeigen"}
        </button>
      )}
    </div>
  );
}
