import { useNavigate } from "@tanstack/react-router";
import { Check, CodeXml, Copy, ExternalLink, NotebookPen } from "lucide-react";
import { useState } from "react";
import { MiraActionCard } from "@/components/mira/MiraActionCard";
import { MiraAnswerText } from "@/components/mira/MiraAnswerText";
import { MiraBrowserPanel } from "./MiraBrowserPanel";
import { WorkNow } from "@/components/work/WorkNow";
import { WorkSteps } from "@/components/work/WorkSteps";
import { handTaskToAloCode } from "@/lib/alo-code/handoff";
import { putAlo } from "@/lib/alo-store";
import type { AgentTurn } from "@/lib/mira-agent/session";

/** One task: while Mira works her plan and steps, afterwards first of all what came out. */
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
  const closing = !working && latest?.kind === "note" ? latest.text : "";
  return (
    <article className="work-turn" data-turn="">
      <p className="work-task">{turn.task}</p>
      {working && (
        <WorkNow
          title="Mira arbeitet"
          steps={steps}
          waiting="Ich mache mir einen Plan …"
          startedAt={turn.startedAt}
          requests={turn.requests}
          limit={turn.limit}
        >
          {plan && <Plan plan={plan} working />}
        </WorkNow>
      )}
      {turn.error && (
        <p role="alert" className="work-error">
          {turn.error}
        </p>
      )}
      {report && (
        <section className="work-answer" aria-label="Ergebnis">
          <MiraAnswerText text={report} flow="blocks" />
          <ReportButtons turn={turn} userId={userId} />
        </section>
      )}
      {turn.browser && <MiraBrowserPanel snapshot={turn.browser} />}
      {closing && <p className="work-closing">{closing}</p>}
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
      {!working && sources.length > 0 && (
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
      {!working && (
        <WorkSteps steps={steps} time={turn.endedAt - turn.startedAt}>
          {plan && <Plan plan={plan} />}
        </WorkSteps>
      )}
    </article>
  );
}

function Plan({
  plan: { steps, finished },
  working,
}: {
  plan: NonNullable<AgentTurn["plan"]>;
  working?: boolean;
}) {
  return (
    <section className="mira-agent-plan" aria-label="Plan">
      <ol>
        {steps.map((step, index) => (
          <li
            key={`${index}-${step}`}
            data-state={index < finished ? "done" : working && index === finished ? "now" : ""}
          >
            <span aria-hidden="true">{index < finished && <Check />}</span>
            {step}
            <span className="sr-only">{index < finished ? "erledigt" : "offen"}</span>
          </li>
        ))}
      </ol>
    </section>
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
      <div className="work-buttons">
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
    <section className="work-card mira-agent-code" aria-label="Auftrag für Alo Code">
      <h2>Auftrag für Alo Code</h2>
      <p>{task}</p>
      <div className="work-buttons">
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
