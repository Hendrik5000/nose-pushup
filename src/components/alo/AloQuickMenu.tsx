import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { feedbackTap } from "@/lib/feedback";
import { getAloOwner } from "@/lib/alo-store";
const Mira = lazy(async () => {
  await import("@/components/chat/nexus-chat.css");
  return { default: (await import("@/components/chat/MiraNexusPanel")).MiraNexusPanel };
});
const Capture = lazy(async () => ({ default: (await import("./QuickCapture")).QuickCapture }));
export function useQuickMenu(userId: string, pathname: string) {
  const [panel, setPanel] = useState<"menu" | "capture" | "mira" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef({ x: 0, y: 0 });
  const consumed = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  function cancel() {
    window.clearTimeout(timer.current);
  }
  useEffect(() => {
    setPanel(null);
    return cancel;
  }, [pathname, userId]);
  function show(next: "menu" | "mira", from: HTMLElement) {
    cancel();
    if (getAloOwner() !== userId) return;
    trigger.current = from;
    setPanel(next);
    feedbackTap();
  }
  const open = (link: HTMLAnchorElement) => show("menu", link);
  const handlers = {
    "aria-keyshortcuts": "Shift+F10",
    onPointerDown(event: PointerEvent<HTMLAnchorElement>) {
      cancel();
      consumed.current = false;
      if (event.button !== 0 || !event.isPrimary) return;
      const link = event.currentTarget;
      origin.current = { x: event.clientX, y: event.clientY };
      timer.current = window.setTimeout(() => {
        consumed.current = true;
        open(link);
      }, 520);
    },
    onPointerMove(event: PointerEvent<HTMLAnchorElement>) {
      if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 10)
        cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(event: React.MouseEvent<HTMLAnchorElement>) {
      event.preventDefault();
      open(event.currentTarget);
    },
    onKeyDown(event: React.KeyboardEvent<HTMLAnchorElement>) {
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
        event.preventDefault();
        open(event.currentTarget);
      }
    },
    onClickCapture(event: React.MouseEvent<HTMLAnchorElement>) {
      if (consumed.current && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
      consumed.current = false;
    },
  };
  const close = () => setPanel(null);
  const dialog = (
    <Dialog
      open={panel !== null}
      onOpenChange={(show) => {
        if (!show) close();
      }}
    >
      <DialogContent
        className="flex max-h-[85dvh] flex-col overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        <DialogTitle>
          {panel === "mira" ? "Mira" : panel === "capture" ? "Schnell erfassen" : "Schnellaktionen"}
        </DialogTitle>
        <DialogDescription>
          Die aktuelle App bleibt geöffnet. Inhalte werden nicht automatisch an Mira übergeben.
        </DialogDescription>
        {panel === "menu" ? (
          <div className="grid gap-2 [&>button]:min-h-11 [&>button]:rounded-xl [&>button]:bg-muted">
            {pathname !== "/chat" && pathname !== "/ai" && (
              <button type="button" onClick={() => setPanel("mira")}>
                Mira in Nexus öffnen
              </button>
            )}
            <button type="button" onClick={() => setPanel("capture")}>
              Notiz oder Aufnahme erstellen
            </button>
          </div>
        ) : (
          <Suspense fallback={<LoadPlace>Bereich wird geladen …</LoadPlace>}>
            {panel === "mira" && (
              <div
                className="nx-sheet flex min-h-0 flex-col"
                style={{ position: "relative", height: "55dvh", transform: "none", inset: "auto" }}
              >
                <Mira key={userId} userId={userId} onBack={close} />
              </div>
            )}
            {panel === "capture" && <Capture userId={userId} onSaved={close} />}
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  );
  return { handlers, dialog, show };
}
