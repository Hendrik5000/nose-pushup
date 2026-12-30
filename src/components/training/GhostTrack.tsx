import { useEffect, useRef, type CSSProperties } from "react";
import { Ghost as GhostIcon } from "lucide-react";
import { celebrate } from "@/lib/alo-alive";
import { ghostAt, ghostText, type Ghost } from "@/lib/ghost";
import "./ghost-track.css";

/** Against one's own best set: both run on the same track, at the pace of that day. */
export function GhostTrack({
  ghost,
  count,
  elapsed,
}: {
  ghost: Ghost;
  count: number;
  elapsed: number;
}) {
  const line = useRef<HTMLSpanElement>(null);
  const goal = ghost.marks.length;
  const beaten = count > goal;
  const was = useRef(beaten);
  useEffect(() => {
    if (beaten && !was.current) celebrate(line.current);
    was.current = beaten;
  }, [beaten]);
  const text = ghostText(ghost, count, elapsed);
  const end = Math.max(goal, count);
  const lead = count - ghostAt(ghost, elapsed);
  return (
    <span className="ghost-track" data-lead={beaten || lead >= 0 ? "" : undefined}>
      <span ref={line} aria-hidden="true">
        <i style={{ "--at": Math.min(1, ghostAt(ghost, elapsed) / end) } as CSSProperties}>
          <GhostIcon />
        </i>
        <i data-own="" style={{ "--at": Math.min(1, count / end) } as CSSProperties} />
      </span>
      <span>{text}</span>
    </span>
  );
}
