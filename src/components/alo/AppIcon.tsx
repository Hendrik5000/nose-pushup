import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { MiraMark } from "@/components/mira/MiraMark";
import { aloAppTurn } from "@/lib/alo-app-sections";
import "./app-icon.css";

/** The one picture of an app or a tool: in the library, in folders and in the dock editor. */
export function AppIcon({
  id,
  Icon,
  turn = aloAppTurn(id),
}: {
  id: string;
  Icon: LucideIcon | typeof MiraMark;
  turn?: number | null;
}) {
  return (
    <span
      className="alo-app-icon"
      data-app={id}
      data-plain={turn === null || undefined}
      style={{ "--app-turn": turn ?? 0 } as CSSProperties}
      aria-hidden="true"
    >
      {id === "mira" ? <MiraMark /> : <Icon />}
    </span>
  );
}
