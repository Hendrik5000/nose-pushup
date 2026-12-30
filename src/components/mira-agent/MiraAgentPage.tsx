import { useNavigate } from "@tanstack/react-router";
import { Check, Database, Globe, Play, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { toast } from "sonner";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraMark } from "@/components/mira/MiraMark";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { MiraModes } from "@/components/mira/MiraModes";
import { allowedSteps } from "@/lib/mira-model";
import { readAccess, writeAccess } from "@/lib/mira-agent/saved";
import { AGENT_STEP_LIMITS, miraAgentSession } from "@/lib/mira-agent/session";
import { AgentSavedTasks } from "./AgentSavedTasks";
import { AgentTurnView } from "./AgentTurnView";
import "@/components/work/work.css";
import "./mira-agent.css";

const ACCESS = [
  { key: "web", label: "Internet", Icon: Globe },
  { key: "data", label: "Alo-Daten", Icon: Database },
] as const;

export function MiraAgentPage({ userId }: { userId: string }) {
  const { running, turns } = useSyncExternalStore(
    miraAgentSession.subscribe,
    miraAgentSession.getState,
    miraAgentSession.getState,
  );
  const [task, setTask] = useState("");
  const [chosen, setChosen] = useState("");
  const [maxSteps, setMaxSteps] = useState<number>(16);
  const [access, setAccess] = useState(() => readAccess(userId));
  const [paid, setPaid] = useState(false);
  const { choices, choice } = useMiraModels(userId, chosen);
  const steps = allowedSteps(choice, maxSteps);
  const navigate = useNavigate();
  const id = useId();
  const ready = Boolean(task.trim() && choice && (!choice.paid || paid) && !running);

  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || !choice) return;
    void miraAgentSession
      .run(userId, task, { choiceId: choice.id, paid, maxSteps, access })
      .then((ended) => {
        if (ended && window.location.pathname !== "/mira-agent")
          toast("Mira ist mit deinem Auftrag fertig.", {
            action: { label: "Ansehen", onClick: () => void navigate({ to: "/mira-agent" }) },
          });
      });
    setTask("");
    setPaid(false);
  };

  const model = (
    <MiraModelField
      id={`${id}-model`}
      choices={choices}
      choice={choice}
      disabled={false}
      className="work-select"
      onChange={(next) => {
        setChosen(next);
        setPaid(false);
      }}
    />
  );
  return (
    <main className="mira-agent work-page">
      <AppPageHeader
        title={<MiraModes active="agent" />}
        subtitle="Plant und erledigt, du bestätigst"
      />
      <div className="work-body" data-split={turns.length > 0 || undefined}>
        {turns.length === 0 ? (
          <div className="mira-agent-welcome">
            <span className="work-now-mark" aria-hidden="true">
              <MiraMark />
            </span>
            <h2>Was soll ich erledigen?</h2>
            <p>
              Nenne mir ein Ziel. Ich plane, sehe nach und bereite alles vor. Gespeichert wird erst,
              was du bestätigst.
            </p>
          </div>
        ) : (
          <ol className="work-turns" aria-label="Aufträge">
            {turns.map((turn, index) => (
              <li key={turn.id}>
                <AgentTurnView
                  turn={turn}
                  userId={userId}
                  working={running && index === turns.length - 1}
                />
              </li>
            ))}
          </ol>
        )}

        <div className="work-side">
          <p role="status" className="sr-only">
            {!running && turns.length > 0 && "Der Auftrag ist zu Ende."}
          </p>
          <form onSubmit={start} className="work-form">
            <label className="work-label" htmlFor={`${id}-task`}>
              {turns.length ? "Nächster Auftrag" : "Dein Auftrag"}
            </label>
            <textarea
              id={`${id}-task`}
              rows={2}
              maxLength={6_000}
              value={task}
              onChange={(event) => setTask(event.target.value)}
              placeholder={
                running
                  ? "Schreib ihn schon auf. Starten kannst du ihn danach."
                  : "Zum Beispiel: Plane mir eine ruhige Woche mit drei Trainings."
              }
            />
            {!running && (
              <>
                <fieldset>
                  <legend>Das darf Mira ansehen</legend>
                  <div className="work-chips">
                    {ACCESS.map(({ key, label, Icon }) => (
                      <label key={key} data-on={access[key] || undefined}>
                        <input
                          type="checkbox"
                          checked={access[key]}
                          onChange={(event) => {
                            const next = { ...access, [key]: event.target.checked };
                            setAccess(next);
                            writeAccess(userId, next);
                          }}
                        />
                        {access[key] ? <Check aria-hidden="true" /> : <Icon aria-hidden="true" />}
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {choice ? (
                  <details className="work-choices">
                    <summary>
                      <SlidersHorizontal aria-hidden="true" />
                      <span>
                        {choice.name}
                        <small>höchstens {steps} Anfragen</small>
                      </span>
                    </summary>
                    {model}
                    <label htmlFor={`${id}-steps`}>Höchstens</label>
                    <select
                      id={`${id}-steps`}
                      className="work-select"
                      value={maxSteps}
                      onChange={(event) => {
                        setMaxSteps(Number(event.target.value));
                        setPaid(false);
                      }}
                    >
                      {AGENT_STEP_LIMITS.map((limit) => (
                        <option key={limit} value={limit}>
                          {limit} KI-Anfragen
                        </option>
                      ))}
                    </select>
                    {steps < maxSteps && (
                      <p>Mit dem gemeinsamen Zugang sind es höchstens {steps}.</p>
                    )}
                  </details>
                ) : (
                  model
                )}
                <p>
                  Dein Auftrag und alles, was Mira dafür liest, geht über Alo an{" "}
                  {choice?.paid ? "Google" : "OpenRouter"}.
                  {access.data &&
                    " Dazu gehören Aufgaben, Termine und Notizen, die der Auftrag braucht."}
                </p>
                {choice?.paid && (
                  <label className="work-consent">
                    <input
                      type="checkbox"
                      checked={paid}
                      onChange={(event) => setPaid(event.target.checked)}
                    />
                    <span>
                      Mögliche Kosten für <strong>{choice.name}</strong> trage ich selbst. Es sind
                      bis zu {steps} Anfragen mit meinem Google-Schlüssel.
                    </span>
                  </label>
                )}
                <div className="work-buttons" data-wide="">
                  <button type="submit" data-main="" disabled={!ready}>
                    <Play aria-hidden="true" /> Loslegen
                  </button>
                  {turns.length > 0 && (
                    <button type="button" onClick={miraAgentSession.end}>
                      <RotateCcw aria-hidden="true" /> Neu anfangen
                    </button>
                  )}
                </div>
              </>
            )}
          </form>
          {!running && <AgentSavedTasks userId={userId} draft={task} onUse={setTask} />}
          <p className="work-note">
            Mira arbeitet weiter, während du in Alo etwas anderes ansiehst. Schließt du Alo oder
            lädst neu, endet der Auftrag, und nicht Gespeichertes ist weg.
          </p>
        </div>
      </div>
    </main>
  );
}
