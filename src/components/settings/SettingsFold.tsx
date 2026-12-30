import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { SettingsPlace } from "./SettingsPieces";

/** One row: what it is, how it is set, and under it the settings themselves once it is opened. */
export function SettingsFold({
  icon,
  turn,
  title,
  state,
  id,
  startOpen = false,
  children,
}: {
  icon: LucideIcon;
  turn: number;
  title: string;
  /** How it is set right now; where that is not known, what it is for. */
  state: ReactNode;
  /** A link with this as its hash finds the row open. */
  id?: string;
  startOpen?: boolean;
  children: ReactNode;
}) {
  const wanted = useLocation({ select: ({ hash }) => Boolean(id) && hash === id }) || startOpen;
  const [open, setOpen] = useState(wanted);
  // What is inside is only loaded once someone wants to see it, and then stays.
  const [used, setUsed] = useState(wanted);
  useEffect(() => {
    if (!wanted) return;
    setOpen(true);
    setUsed(true);
  }, [wanted]);
  return (
    <details
      id={id}
      className="settings-fold"
      open={open}
      onToggle={(event) => {
        if (event.target !== event.currentTarget) return;
        setOpen(event.currentTarget.open);
        if (event.currentTarget.open) setUsed(true);
      }}
    >
      <summary className="settings-place">
        <SettingsPlace icon={icon} turn={turn} title={title}>
          {state}
        </SettingsPlace>
      </summary>
      {used && <div className="settings-fold-body">{children}</div>}
    </details>
  );
}
