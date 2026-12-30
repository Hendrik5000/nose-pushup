import type { CSSProperties } from "react";
import { personTurn } from "@/lib/standings";
import "./person-avatar.css";

/** Picture or first letter in the colour of this person. The name stands beside it. */
export function PersonAvatar({
  id,
  name,
  picture,
}: {
  id: string;
  name: string;
  picture?: string | null;
}) {
  return (
    <span
      className="person-avatar"
      aria-hidden="true"
      style={{ "--person-turn": personTurn(id) } as CSSProperties}
    >
      {picture ? (
        <img loading="lazy" decoding="async" src={picture} alt="" />
      ) : (
        name.trim().slice(0, 1).toUpperCase() || "?"
      )}
    </span>
  );
}
