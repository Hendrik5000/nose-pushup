import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  CircleAlert,
  CodeXml,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Info,
  NotebookPen,
  PenLine,
  Search,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { MiraActionCard } from "@/components/mira/MiraActionCard";
import { MiraAnswerText } from "@/components/mira/MiraAnswerText";
import { handTaskToAloCode } from "@/lib/alo-code/handoff";
import { putAlo } from "@/lib/alo-store";
import type { AgentStep, AgentTurn } from "@/lib/mira-agent/session";

const STEP_ICONS: Record<AgentStep["kind"], LucideIcon> = {
  search: Search,
  read: Globe,
  data: Database,
  propose: PenLine,
  code: CodeXml,
  failed: CircleAlert,
  note: Info,
};

/** One task: the plan, what Mira did, what she prepared and what came out. */
export function AgentTurnView({
  turn,
  userId,
  working,
}: {
  turn: AgentTurn;
  userId: string;
  working: boolean;
}) {
  const { plan, steps, proposals, sources, report } = turn;
  const latest = steps.at(-1);
  return (
    <article className="mira-agent-turn" data-working={working || undefined}>
      <p className="mira-agent-task">{turn.task}</p>
      {(working || plan) && (
        <section className="mira-agent-plan" aria-label="Plan">
          <h2>{working ? "Mira arbeitet" : "So bin ich vorgegangen"}</h2>
          {plan && (
            <ol>
              {plan.steps.map((step, index) => (
                <li
                  key={`${index}-${step}`}
                  data-state={
                    index < plan.finished ? "done" : working && index === plan.finished ? "now" : ""
                  }
                >
                  <span aria-hidden="true">{index < plan.finished && <Check />}</span>
                  {step}
                  <span className="sr-only">{index < plan.finished ? "erledigt" : "offen"}</span>
                </li>
              ))}
            </ol>
          )}
          {working && (
            <p role="status" key={latest?.id}>
              {latest?.text ?? "Ich mache mir einen Plan …"}
            </p>
          )}
        </section>
      )}
      {steps.length > 0 && (
        <details className="mira-agent-steps">
          <summary>{steps.length === 1 ? "1 Schritt" : `${steps.length} Schritte`} ansehen</summary>
          <ul>
            {steps.map(({ id, kind, text }) => {
              const Icon = STEP_ICONS[kind];
              return (
                <li key={id} data-kind={kind}>
                  <Icon aria-hidden="true" />
                  <span>
                    {kind === "failed" && "Nicht geklappt: "}
                    {text}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {turn.error && (
        <p role="alert" className="mira-agent-error">
          {turn.error}
        </p>
      )}
      {report && (
        <section className="mira-agent-report" aria-label="Ergebnis">
          <MiraAnswerText text={report} flow="blocks" />
          <ReportButtons turn={turn} userId={userId} />
        </section>
      )}
      {proposals.length > 0 && (
        <section className="mira-agent-proposals" aria-label="Zur Bestätigung">
          <h2>Das habe ich vorbereitet</h2>
          {proposals.map((card, index) => (
            <MiraActionCard
              key={index}
              action={card}
              userId={userId}
              place={`agent-${turn.id}-${index}`}
            />
          ))}
        </section>
      )}
      {turn.codeTask && <CodeTask task={turn.codeTask} userId={userId} />}
      {sources.length > 0 && (
        <section className="mira-agent-sources" aria-label="Gelesene Seiten">
          <h2>Gelesen</h2>
          <ul>
            {sources.map(({ title, url }) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {title} <ExternalLink aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function ReportButtons({ turn, userId }: { turn: AgentTurn; userId: string }) {
  const [said, setSaid] = useState("");
  const [saved, setSaved] = useState(false);
  const save = () => {
    try {
      putAlo(
        "capture",
        {
          title: turn.task.replace(/\s+/g, " ").slice(0, 80),
          text: turn.report,
          url: "",
          area: "all",
          collectionId: "all",
          source: "Mira",
        },
        undefined,
        userId,
      );
      setSaved(true);
      setSaid("In der Schnellablage gespeichert.");
    } catch {
      setSaid("Das ließ sich nicht speichern.");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(turn.report);
      setSaid("Kopiert.");
    } catch {
      setSaid("Kopieren ging hier nicht.");
    }
  };
  return (
    <>
      <div className="mira-agent-buttons">
        <button type="button" onClick={save} disabled={saved}>
          <NotebookPen aria-hidden="true" /> Als Notiz speichern
        </button>
        <button type="button" onClick={() => void copy()}>
          <Copy aria-hidden="true" /> Kopieren
        </button>
      </div>
      <p role="status">{said}</p>
    </>
  );
}

function CodeTask({ task, userId }: { task: string; userId: string }) {
  const navigate = useNavigate();
  return (
    <section className="mira-agent-code" aria-label="Auftrag für Alo Code">
      <h2>Auftrag für Alo Code</h2>
      <p>{task}</p>
      <div className="mira-agent-buttons">
        <button
          type="button"
          data-main=""
          onClick={() => {
            handTaskToAloCode(userId, task);
            void navigate({ to: "/alo-code" });
          }}
        >
          <CodeXml aria-hidden="true" /> In Alo Code öffnen
        </button>
      </div>
    </section>
  );
}
