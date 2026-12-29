import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  CheckCheck,
  Dumbbell,
  ListTodo,
  MessageCircle,
  Moon,
  NotebookPen,
  Sun,
  Wrench,
} from "lucide-react";
import { MiraSpark } from "@/components/mira/MiraSpark";
import { TOOL_ICONS } from "@/components/tools/tool-icons";
import { openAloTool } from "@/lib/alo-tools";
import type { AloWorkspaceToolId } from "@/lib/home-app-menus";
import { confirmAction, previewMode, undoAction } from "@/lib/mira-actions";
import { doMiraAction, undoMiraSteps } from "@/lib/mira-doing";
import { handoffToMira, readMiraDraft } from "@/lib/mira-handoff";
import { searchCommands, type SearchCommand } from "@/lib/search-commands";
import { offerUndo } from "@/lib/undo";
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
  if (command.kind === "mira") return <MiraSpark />;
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
  onDone,
}: {
  userId: string;
  query: string;
  onNavigate: () => void;
  onOpenAlo: (tab: AloWorkspaceToolId) => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const [problem, setProblem] = useState("");
  const commands = useMemo(() => searchCommands(query), [query]);
  if (!userId || !commands.length) return null;

  const run = (command: SearchCommand) => {
    setProblem("");
    try {
      if (command.kind === "save") {
        const steps = doMiraAction(command.card, userId);
        offerUndo(command.done, () => {
          if (undoMiraSteps(steps, userId)) throw new Error("Das wurde inzwischen geändert.");
        });
        onDone();
      } else if (command.kind === "mode") {
        const result = confirmAction(previewMode(userId, command.mode));
        offerUndo(
          command.mode === "light" ? "Alo ist jetzt hell." : "Alo ist jetzt dunkel.",
          () => {
            undoAction(result);
          },
        );
        onDone();
      } else if (command.kind === "tab") {
        onOpenAlo(command.tab);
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
        if (command.kind === "tool") openAloTool(command.tool, command.start);
        else void navigate({ to: command.kind === "mira" ? "/ai" : command.to });
      }
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Das hat nicht geklappt.");
    }
  };

  return (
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
  );
}
