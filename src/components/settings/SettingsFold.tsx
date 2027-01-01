import { useEffect, useState, type ReactNode } from "react";
import { useBlocker, useLocation } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useGlidingHeight } from "@/lib/use-gliding-height";
import { SettingsIcon, SettingsPlace } from "./SettingsPieces";
import "./settings-window.css";

/** From one window to another: the router ignores a link to the address that is already open. */
const SHOW_WINDOW = "alo-settings-window";

/** Going back closes the window first, as everywhere on a phone; the page stays. */
function BackCloses({ onBack }: { onBack: () => void }) {
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => {
      if (action !== "BACK") return false;
      onBack();
      return true;
    },
  });
  return null;
}

/**
 * One row: what it is and how it is set. A tap opens the settings themselves in a window of their
 * own. What leads out of the window without leaving the page carries `data-closes-window`.
 */
export function SettingsFold({
  icon,
  turn,
  title,
  state,
  id,
  startOpen = false,
  onOpenChange,
  children,
}: {
  icon: LucideIcon;
  turn: number;
  title: string;
  /** How it is set right now; where that is not known, what it is for. */
  state: ReactNode;
  /** A link with this as its hash finds the window open. */
  id?: string;
  startOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const wanted = useLocation({ select: ({ hash }) => Boolean(id) && hash === id }) || startOpen;
  const [open, setOpen] = useState(false);
  const content = useGlidingHeight();
  const change = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  useEffect(() => {
    if (wanted) setOpen(true);
  }, [wanted]);
  useEffect(() => {
    if (!id) return;
    const show = (event: Event) => {
      if ((event as CustomEvent<string>).detail === id) setOpen(true);
    };
    window.addEventListener(SHOW_WINDOW, show);
    return () => window.removeEventListener(SHOW_WINDOW, show);
  }, [id]);
  return (
    <>
      <button
        type="button"
        id={id}
        className="settings-fold settings-place"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => change(true)}
      >
        <SettingsPlace icon={icon} turn={turn} title={title}>
          {state}
        </SettingsPlace>
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          className="settings-window"
          // The window itself, not its first field: otherwise the keyboard covers half of it.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
        >
          <BackCloses onBack={() => change(false)} />
          <header>
            <SettingsIcon icon={icon} turn={turn} />
            <div>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{state}</DialogDescription>
            </div>
          </header>
          <div
            ref={content}
            className="settings-window-body"
            onClick={(event) => {
              const way = (event.target as Element).closest("[data-closes-window]");
              if (!way) return;
              change(false);
              const next = way instanceof HTMLAnchorElement && way.hash.slice(1);
              if (next) window.dispatchEvent(new CustomEvent(SHOW_WINDOW, { detail: next }));
            }}
          >
            {children}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
