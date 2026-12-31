import { Database, Globe } from "lucide-react";
import { useId, useState } from "react";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { allowedSteps } from "@/lib/mira-model";
import { readAccess, readAgentSteps, writeAccess, writeAgentSteps } from "@/lib/mira-agent/saved";
import { AGENT_STEP_LIMITS, agentSteps } from "@/lib/mira-agent/session";
import { useWorkMemory } from "@/lib/use-work-memory";
import { keepWork } from "@/lib/work-memory";
import "@/components/work/work.css";

const ACCESS = [
  { key: "web", label: "Internet", about: "Sucht und liest öffentliche Seiten", Icon: Globe },
  {
    key: "data",
    label: "Alo-Daten",
    about: "Liest Aufgaben, Termine und Notizen, wenn ein Auftrag sie braucht",
    Icon: Database,
  },
] as const;

/** What Mira's agent may look at and what it thinks with. It holds for every task from now on. */
export function AgentSettings({ userId, onChange }: { userId: string; onChange: () => void }) {
  const [access, setAccess] = useState(() => readAccess(userId));
  const [maxSteps, setMaxSteps] = useState(() => agentSteps(readAgentSteps(userId)));
  const { model } = useWorkMemory(userId, "agent");
  const { choices, choice, unavailable } = useMiraModels(userId, model);
  const steps = allowedSteps(choice, maxSteps);
  const id = useId();
  return (
    <div className="work-page work-setup">
      <fieldset>
        <legend>Das darf Mira ansehen</legend>
        {ACCESS.map(({ key, label, about, Icon }) => (
          <label key={key} className="work-switch">
            <Icon aria-hidden="true" />
            <span>
              {label}
              <small>{about}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={access[key]}
              onChange={(event) => {
                const next = { ...access, [key]: event.target.checked };
                setAccess(next);
                writeAccess(userId, next);
                onChange();
              }}
            />
          </label>
        ))}
      </fieldset>
      <div>
        <MiraModelField
          id={`${id}-model`}
          choices={choices}
          choice={choice}
          unavailable={unavailable}
          disabled={false}
          className="work-select"
          onChange={(next) => keepWork(userId, "agent", { model: next })}
        />
        {choice?.paid && (
          <p>Kann Geld kosten. Mira fragt dich vor jedem Auftrag, bevor sie damit anfängt.</p>
        )}
        {model && <p>Gilt, bis du Alo neu lädst. Danach wählt Mira wieder selbst.</p>}
      </div>
      <div>
        <label htmlFor={`${id}-steps`}>Höchstens so viele Anfragen je Auftrag</label>
        <select
          id={`${id}-steps`}
          className="work-select"
          value={maxSteps}
          onChange={(event) => {
            const next = Number(event.target.value);
            setMaxSteps(next);
            writeAgentSteps(userId, next);
            onChange();
          }}
        >
          {AGENT_STEP_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit} KI-Anfragen
            </option>
          ))}
        </select>
        {steps < maxSteps && <p>Mit dem gemeinsamen Zugang sind es höchstens {steps}.</p>}
      </div>
    </div>
  );
}
