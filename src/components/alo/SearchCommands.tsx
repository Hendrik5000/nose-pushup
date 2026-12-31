import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  CheckCheck,
  Calculator,
  Copy,
  Ruler,
  Dumbbell,
  ListTodo,
  MessageCircle,
  Moon,
  NotebookPen,
  Sun,
  Wrench,
} from "lucide-react";
import { MiraMark } from "@/components/mira/MiraMark";
import { TOOL_ICONS } from "@/components/tools/tool-icons";
import type { AloToolId } from "@/lib/alo-tools";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import type { AloWorkspaceToolId } from "@/lib/home-app-menus";
import { confirmAction, previewMode, undoAction } from "@/lib/mira-actions";
import { doMiraAction, undoMiraSteps } from "@/lib/mira-doing";
import { handoffToMira, readMiraDraft } from "@/lib/mira-handoff";
import { searchCommands, type SearchCommand } from "@/lib/search-commands";
import { offerUndo } from "@/lib/undo";
import { spotlightAnswer, type SpotlightAnswer } from "@/lib/spotlight-answer";
import "./search-commands.css";

const PICTURES = {
  light: Sun,
  dark: Moon,
  training: Dumbbell,
  chat: MessageCircle,
  alarm: AlarmClock,
  capture: NotebookPen,
  today: ListTodo,
} as const;

function CommandPicture({ command }: { command: SearchCommand }) {
  if (command.kind === "mira") return <MiraMark />;
  const Picture =
    command.kind === "tool"
      ? TOOL_ICONS[command.tool]
      : command.kind === "save"
        ? CheckCheck
        : (PICTURES[command.id as keyof typeof PICTURES] ?? Wrench);
  return <Picture aria-hidden="true" />;
}

/** What the search can do right away. The row says all of it; one tap does it, one takes it back. */
export function SearchCommands({
  userId,
  query,
  onNavigate,
  onOpenAlo,
  onOpenTool,
  onDone,
}: {
  userId: string;
  query: string;
  onNavigate: () => void;
  onOpenAlo: (tab: AloWorkspaceToolId) => void;
  onOpenTool: (id: AloToolId, start?: string) => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const [problem, setProblem] = useState("");
  const [epoch] = useState(getAloOwnerEpoch);
  const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const commands = useMemo(() => searchCommands(query), [query]);
  const answer = useMemo(() => spotlightAnswer(query), [query]);
  if (!userId || !current() || (!commands.length && !answer)) return null;

  const run = (command: SearchCommand) => {
    if (!current()) return;
    setProblem("");
    try {
      if (command.kind === "save") {
        const steps = doMiraAction(command.card, userId);
        offerUndo(command.done, () => {
          if (!current() || undoMiraSteps(steps, userId))
            throw new Error("Das wurde inzwischen geändert.");
        });
        onDone();
      } else if (command.kind === "mode") {
        const result = confirmAction(previewMode(userId, command.mode));
        offerUndo(
          command.mode === "light" ? "Alo ist jetzt hell." : "Alo ist jetzt dunkel.",
          () => {
            if (!current()) throw new Error("Konto gewechselt.");
            undoAction(result);
          },
        );
        onDone();
      } else if (command.kind === "tab") {
        onOpenAlo(command.tab);
      } else if (command.kind === "tool") {
        onOpenTool(command.tool, command.start);
      } else {
        if (command.kind === "mira")
          handoffToMira({
            userId,
            sessionId: "",
            expectedDraft: readMiraDraft(""),
            text: command.text,
            choice: "new",
          });
        onNavigate();
        void navigate({ to: command.kind === "mira" ? "/ai" : command.to });
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Das hat nicht geklappt.");
    }
  };

  return (
    <>
      {answer && <InstantAnswer key={answer.input} answer={answer} userId={userId} epoch={epoch} />}
      {commands.length > 0 && (
        <section className="search-commands" aria-label="Direkt erledigen">
          <ul>
            {commands.map((command) => (
              <li key={command.id}>
                <button type="button" data-kind={command.kind} onClick={() => run(command)}>
                  <span aria-hidden="true">
                    <CommandPicture command={command} />
                  </span>
                  {command.label}
                </button>
              </li>
            ))}
          </ul>
          {problem && <p role="alert">{problem}</p>}
        </section>
      )}
    </>
  );
}

function InstantAnswer({
  answer,
  userId,
  epoch,
}: {
  answer: SpotlightAnswer;
  userId: string;
  epoch: number;
}) {
  const [copyStatus, setCopyStatus] = useState("");
  const Icon = answer.kind === "calculation" ? Calculator : Ruler;
  const title = answer.kind === "calculation" ? "Rechner" : "Einheiten";
  const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
  const copy = async () => {
    if (!current()) return;
    try {
      await navigator.clipboard.writeText(answer.text);
      if (current()) setCopyStatus("Ergebnis kopiert.");
    } catch {
      if (current()) setCopyStatus("Kopieren nicht möglich. Das Ergebnis kann markiert werden.");
    }
  };
  return (
    <section className="spotlight-answer" aria-label="Sofortergebnis">
      <header>
        <Icon size={16} aria-hidden="true" />
        <span>{title}</span>
        <small>Auf diesem Gerät</small>
      </header>
      <p className="spotlight-expression">{answer.input}</p>
      <div className="spotlight-reading" aria-live="polite">
        <strong className="spotlight-value">
          {answer.approximate ? "≈ " : "= "}
          {answer.text}
        </strong>
        <button type="button" className="alo-btn" onClick={copy} aria-label="Ergebnis kopieren">
          <Copy size={16} aria-hidden="true" />
          Kopieren
        </button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </section>
  );
}
