import { useNavigate } from "@tanstack/react-router";
import { BookmarkCheck, Monitor, Settings2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PeakLand } from "@/components/alo/HorizonScenes";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { WorkAsk, WorkChat, WorkSettingsLink } from "@/components/work/WorkChat";
import { localDay } from "@/lib/alo-store";
import { isDue, readAccess, readAgentSteps, readSavedTasks } from "@/lib/mira-agent/saved";
import { agentSteps, miraAgentSession } from "@/lib/mira-agent/session";
import { allowedSteps } from "@/lib/mira-model";
import { useWorkMemory } from "@/lib/use-work-memory";
import { keepWork } from "@/lib/work-memory";
import { AgentSavedTasks } from "./AgentSavedTasks";
import { AgentTurnView } from "./AgentTurnView";
import { MiraComputerDialog } from "./MiraComputerDialog";
import "./mira-agent.css";

const dueToday = (userId: string) => {
  const day = localDay();
  return readSavedTasks(userId).filter((task) => isDue(task, day)).length;
};

export function MiraAgentPage({ userId }: { userId: string }) {
  const { running, turns } = useSyncExternalStore(
    miraAgentSession.subscribe,
    miraAgentSession.getState,
    miraAgentSession.getState,
  );
  const { model, draft } = useWorkMemory(userId, "agent");
  const { choice, choices, unavailable } = useMiraModels(userId, model);
  const [access] = useState(() => readAccess(userId));
  const [wantedSteps] = useState(() => agentSteps(readAgentSteps(userId)));
  const [asking, setAsking] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [computerOpen, setComputerOpen] = useState(false);
  const [due, setDue] = useState(() => dueToday(userId));
  const steps = allowedSteps(choice, wantedSteps);
  const navigate = useNavigate();
  const service = choice?.provider.id === "google" ? "Google Gemini" : "OpenRouter";
  const onlyFree =
    choice?.provider.id === "openrouter" &&
    !choices.some((entry) => entry.provider.id === "google");

  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const write = (text: string) => {
    keepWork(userId, "agent", { draft: text });
    // A yes belongs to the task it was asked for.
    setAsking(null);
  };
  const start = (paid: boolean) => {
    if (!choice || running || !draft.trim() || (choice.paid && (!paid || asking !== choice.id)))
      return;
    void miraAgentSession
      .run(userId, draft, { choiceId: choice.id, paid, maxSteps: wantedSteps, access })
      .then((ended) => {
        if (ended && window.location.pathname !== "/mira-agent")
          toast("Mira ist mit deinem Auftrag fertig.", {
            action: { label: "Ansehen", onClick: () => void navigate({ to: "/mira-agent" }) },
          });
      });
    write("");
  };

  return (
    <>
      <WorkChat
        mode="agent"
        className="mira-agent"
        info={
          choice?.name ??
          (unavailable ? unavailable + " nicht verfügbar" : "Noch kein Zugang zur KI")
        }
        picture={<PeakLand />}
        greeting="Was soll ich erledigen?"
        welcome={
          choice ? (
            due > 0 && (
              <button type="button" className="work-hint" onClick={() => setSaved(true)}>
                <BookmarkCheck aria-hidden="true" />
                {due === 1
                  ? "Ein gemerkter Auftrag ist heute dran"
                  : `${due} gemerkte Aufträge sind heute dran`}
              </button>
            )
          ) : (
            <MiraModelField
              id="agent-model"
              choices={[]}
              unavailable={unavailable}
              choice={undefined}
              disabled
              className="work-select"
              onChange={() => {}}
            />
          )
        }
        latest={turns.at(-1)?.id ?? null}
        running={running}
        draft={draft}
        label={turns.length ? "Nächster Auftrag" : "Dein Auftrag"}
        placeholder={running ? "Schon mal aufschreiben …" : "Nenne mir ein Ziel …"}
        canSend={Boolean(draft.trim() && choice)}
        onDraft={write}
        onSend={() => (choice?.paid ? setAsking(choice.id) : start(false))}
        onStop={miraAgentSession.stop}
        onNew={turns.length > 0 && !running ? miraAgentSession.end : undefined}
        menu={(close) => (
          <>
            <button
              type="button"
              onClick={() => {
                close();
                setSaved(true);
              }}
            >
              <BookmarkCheck aria-hidden="true" /> Gemerkte Aufträge
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                setComputerOpen(true);
              }}
            >
              <Monitor aria-hidden="true" /> Arbeitscomputer
            </button>
            <WorkSettingsLink mode="agent">
              <Settings2 aria-hidden="true" /> Modell und Zugriffe
            </WorkSettingsLink>
          </>
        )}
        above={
          choice &&
          asking === choice.id && (
            <WorkAsk
              title={`Mit ${choice.name} starten?`}
              yes="Ja, starten"
              onYes={() => start(true)}
              onNo={() => setAsking(null)}
            >
              <p>
                Mögliche Kosten für <strong>{choice.name}</strong> trägst du selbst. Es sind bis zu{" "}
                {steps} Anfragen mit deinem Google-Schlüssel.
              </p>
            </WorkAsk>
          )
        }
        note={
          running
            ? "Läuft weiter, während du in Alo etwas anderes ansiehst. Nur nicht neu laden."
            : turns.length === 0 &&
              choice &&
              `Dein Auftrag und was Mira dafür liest${access.data ? ", auch aus deinen Alo-Daten" : ""}, geht über Alo an ${service}.${onlyFree ? " Gemini ist momentan nicht aktiv." : ""}`
        }
      >
        {turns.length > 0 && (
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
        <p role="status" className="sr-only">
          {!running && turns.length > 0 && "Der Auftrag ist zu Ende."}
        </p>
      </WorkChat>
      {computerOpen && (
        <MiraComputerDialog userId={userId} onClose={() => setComputerOpen(false)} />
      )}
      {saved && (
        <AgentSavedTasks
          userId={userId}
          draft={draft}
          onUse={write}
          onClose={() => {
            setSaved(false);
            setDue(dueToday(userId));
          }}
        />
      )}
    </>
  );
}
