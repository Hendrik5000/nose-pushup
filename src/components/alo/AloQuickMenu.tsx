import { MiraMark } from "@/components/mira/MiraMark";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ChevronRight, NotebookPen, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ASK_MIRA } from "@/components/mira/AskMiraButton";
import { LoadPlace } from "@/components/alo/LoadProblem";
import { feedbackTap } from "@/lib/feedback";
import { getAloOwner } from "@/lib/alo-store";
import { miraPageQuestions } from "@/lib/mira-start";
const Mira = lazy(async () => {
  await import("@/components/chat/nexus-chat.css");
  return { default: (await import("@/components/chat/MiraNexusPanel")).MiraNexusPanel };
});
const Capture = lazy(async () => ({ default: (await import("./QuickCapture")).QuickCapture }));
/** One line of the quick actions: picture, what it does, and a hint below. */
function Action({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-label={label} onClick={onClick}>
      <span aria-hidden="true">{icon}</span>
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

/** `more` adds what only the dock itself knows, such as its own editor and the last apps. */
export function useQuickMenu(
  userId: string,
  pathname: string,
  more?: (close: () => void) => ReactNode,
) {
  const [panel, setPanel] = useState<"menu" | "capture" | "mira" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef({ x: 0, y: 0 });
  const consumed = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const searching = useRef(false);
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
  const ask = useRef(show);
  useEffect(() => {
    ask.current = show;
  });
  // The button in the head of each page; only the shell itself listens.
  useEffect(() => {
    if (!more) return;
    const onAsk = (event: Event) => {
      const from = (event as CustomEvent).detail;
      if (from instanceof HTMLElement) ask.current("mira", from);
    };
    window.addEventListener(ASK_MIRA, onAsk);
    return () => window.removeEventListener(ASK_MIRA, onAsk);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- whether there is a shell never changes
  }, []);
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
          // The search takes over only now, so the two never fight over the focus.
          if (searching.current)
            window.dispatchEvent(new CustomEvent("alo-open", { detail: "search" }));
          searching.current = false;
        }}
      >
        <DialogTitle>
          {panel === "mira" ? "Mira" : panel === "capture" ? "Schnell erfassen" : "Schnellaktionen"}
        </DialogTitle>
        <DialogDescription className={panel === "menu" ? "sr-only" : undefined}>
          Die aktuelle App bleibt geöffnet. Inhalte werden nicht automatisch an Mira übergeben.
        </DialogDescription>
        {panel === "menu" ? (
          <>
            <div className="alo-actions">
              {pathname !== "/chat" && pathname !== "/ai" && (
                <Action
                  icon={<MiraMark />}
                  label="Mira in Nexus öffnen"
                  hint="Kurz fragen, ohne die App zu verlassen"
                  onClick={() => setPanel("mira")}
                />
              )}
              <Action
                icon={<NotebookPen />}
                label="Notiz oder Aufnahme erstellen"
                hint="Text, Link, Bild oder Sprache festhalten"
                onClick={() => setPanel("capture")}
              />
              <Action
                icon={<Search />}
                label="Überall suchen"
                hint="Apps, Notizen und Gespeichertes finden"
                onClick={() => {
                  searching.current = true;
                  close();
                }}
              />
            </div>
            {more?.(close)}
          </>
        ) : (
          <Suspense fallback={<LoadPlace>Bereich wird geladen …</LoadPlace>}>
            {panel === "mira" && (
              <div
                className="nx-sheet mira-quick flex min-h-0 flex-col"
                style={{ position: "relative", transform: "none", inset: "auto" }}
              >
                <Mira
                  key={userId}
                  userId={userId}
                  onBack={close}
                  questions={miraPageQuestions(pathname).questions}
                />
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
