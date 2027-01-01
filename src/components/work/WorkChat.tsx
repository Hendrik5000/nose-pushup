import { BorderBeam, GlideMark } from "@/components/alo/CraftLight";
import { Link } from "@tanstack/react-router";
import { ArrowUp, MessageSquarePlus, Plus, Settings2, Square } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { AloHorizon } from "@/components/alo/AloHorizon";
import { AloPageSidebarTrigger } from "@/components/alo/AloPageSidebar";
import { MiraModes } from "@/components/mira/MiraModes";
import { scrollMotion } from "@/lib/alo-motion";
import type { WorkMode } from "@/lib/work-memory";
// The looks of Mira's chat, in the order she loads them.
import "@/mira-attachments.css";
import "@/mira-chat-design.css";
import "@/mira-pr52-design.css";
import "@/mira-mascot.css";
import "@/components/mira/mira-chat.css";
import "./work.css";

const PLACES = {
  agent: { path: "/mira-agent", row: "agent", settings: "Einstellungen vom Agent öffnen" },
  code: { path: "/alo-code", row: "alo-code", settings: "Einstellungen von Alo Code öffnen" },
} as const;

/** The row in Mira's settings where one of the two is set up. The way back leads here again. */
export function WorkSettingsLink({
  mode,
  className,
  children,
  label,
}: {
  mode: WorkMode;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  const { path, row } = PLACES[mode];
  return (
    <Link
      to="/settings/apps/$appId"
      params={{ appId: "mira" }}
      search={{ from: path }}
      hash={row}
      aria-label={label}
      title={label}
      className={className}
    >
      {children}
    </Link>
  );
}

/**
 * Mira's agent and Alo Code are talked to the way Mira is: the same head, the same field at the
 * lower edge, the conversation in between. Only the picture behind an empty chat is their own.
 */
export function WorkChat({
  mode,
  name,
  info,
  picture,
  greeting,
  welcome,
  latest,
  running,
  draft,
  label,
  placeholder,
  canSend,
  onDraft,
  onSend,
  onStop,
  onNew,
  menu,
  above,
  note,
  className,
  children,
}: {
  mode: WorkMode;
  name?: string;
  /** Under the name: what it works with. */
  info: ReactNode;
  /** Behind the empty chat. */
  picture: ReactNode;
  greeting: string;
  /** Under the greeting, only what has to be done or said before the first task. */
  welcome?: ReactNode;
  /** The newest task; null while there is none. */
  latest: number | null;
  running: boolean;
  draft: string;
  label: string;
  placeholder: string;
  canSend: boolean;
  onDraft: (text: string) => void;
  onSend: () => void;
  onStop: () => void;
  onNew?: () => void;
  menu: (close: () => void) => ReactNode;
  /** Between the conversation and the field: a question that has to be answered first. */
  above?: ReactNode;
  note?: ReactNode;
  className: string;
  children: ReactNode;
}) {
  const talk = useRef<HTMLDivElement>(null);
  const empty = latest === null;
  // A new task goes to the top, so what happens with it has the whole page. The same place
  // is right once it is done, because the result comes first.
  useEffect(() => {
    if (latest === null) return;
    const turns = talk.current?.querySelectorAll("[data-turn]");
    turns?.[turns.length - 1]?.scrollIntoView({ block: "start", behavior: scrollMotion() });
  }, [latest, running]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (running) onStop();
    else if (canSend) onSend();
  };
  const sendWithEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || running) return;
    if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <main
      className={`alo-classic-mira alo-tablet-mira alo-mira-sketch-page work-page work-chat ${className}`}
    >
      {empty && <AloHorizon>{picture}</AloHorizon>}
      <header className="alo-mira-sketch-header">
        <AloPageSidebarTrigger />
        <div className="alo-mira-sketch-meta">
          <h1 className="alo-mira-companion-header alo-mira-companion-header-name">
            <MiraModes active={mode} name={name} />
          </h1>
          <span className="alo-mira-sketch-provider">{info}</span>
        </div>
        {onNew ? (
          <button
            type="button"
            className="alo-mira-sketch-control"
            aria-label="Neu anfangen"
            title="Neu anfangen"
            onClick={onNew}
          >
            <MessageSquarePlus aria-hidden="true" />
          </button>
        ) : (
          <span />
        )}
        <WorkSettingsLink
          mode={mode}
          className="alo-mira-sketch-control"
          label={PLACES[mode].settings}
        >
          <Settings2 aria-hidden="true" />
        </WorkSettingsLink>
      </header>

      <div
        ref={talk}
        className="alo-classic-mira-messages"
        role="region"
        aria-label="Verlauf"
        tabIndex={empty ? undefined : 0}
      >
        {empty && (
          <div className="mira-chat-welcome">
            <h2 className="studio-greeting">
              <span>{greeting}</span>
            </h2>
            {welcome}
          </div>
        )}
        {children}
      </div>

      <div className="alo-mira-sketch-composer-wrap">
        {above}
        <form
          onSubmit={submit}
          data-working={running || undefined}
          className="mira-classic-composer-form alo-mira-capsule-composer"
        >
          {running && <BorderBeam />}
          <WorkMenu>{menu}</WorkMenu>
          <textarea
            rows={1}
            aria-label={label}
            placeholder={placeholder}
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={sendWithEnter}
          />
          {running ? (
            <button type="submit" aria-label="Anhalten">
              <Square fill="currentColor" size={14} aria-hidden="true" />
            </button>
          ) : (
            <button type="submit" aria-label="Auftrag starten" disabled={!canSend}>
              <ArrowUp size={20} aria-hidden="true" />
            </button>
          )}
        </form>
        {note && <p className="work-note">{note}</p>}
      </div>
    </main>
  );
}

/** The plus beside the field, like the one Mira has. */
function WorkMenu({ children }: { children: (close: () => void) => ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const menu = box.current;
      if (menu?.open && !event.composedPath().includes(menu)) menu.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const close = useCallback(() => {
    if (!box.current?.open) return;
    box.current.open = false;
    box.current.querySelector("summary")?.focus({ preventScroll: true });
  }, []);
  return (
    <details
      ref={box}
      className="mira-attachment-picker alo-mira-attachment-picker alo-mira-unified-picker"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !box.current?.open) return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <summary aria-label="Mehr zum Auftrag">
        <Plus aria-hidden="true" className="alo-mira-attachment-icon" />
      </summary>
      <div
        className="mira-attachment-menu"
        role="group"
        aria-label="Mehr zum Auftrag"
        data-glide=""
      >
        <GlideMark />
        {children(close)}
      </div>
    </details>
  );
}

/** What has to be allowed for one task. Asked after sending and before anything leaves. */
export function WorkAsk({
  title,
  yes,
  onYes,
  onNo,
  children,
}: {
  title: string;
  yes: string;
  onYes: () => void;
  onNo: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  // The keyboard goes to the question itself, never straight to the yes.
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <section ref={box} tabIndex={-1} className="work-ask" aria-label={title}>
      <h2>{title}</h2>
      {children}
      <div className="work-buttons" data-wide="">
        <button type="button" onClick={onNo}>
          Zurück
        </button>
        <button type="button" data-main="" onClick={onYes}>
          {yes}
        </button>
      </div>
    </section>
  );
}
