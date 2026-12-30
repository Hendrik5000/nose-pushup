import { useEffect, useId, useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { Check, FolderGit2, LogOut, Play, SlidersHorizontal } from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { MiraModes } from "@/components/mira/MiraModes";
import { WorkNow } from "@/components/work/WorkNow";
import { PathText, WorkSteps } from "@/components/work/WorkSteps";
import { clearTaskForAloCode, taskForAloCode } from "@/lib/alo-code/handoff";
import {
  aloCodeSession,
  readSetup,
  saveSetup,
  STEP_LIMITS,
  type AloCodeState,
} from "@/lib/alo-code/session";
import { otherModels, strongModels } from "@/lib/alo-code/models";
import { CODE_STAGES, codeStage, codeTurns } from "@/lib/alo-code/turns";
import { allowedSteps } from "@/lib/mira-model";
import { findFreeCodeModel, FREE_CODE_MODEL, isFreeCodeModel } from "@/lib/alo-code/omniroute";
import { AloCodeChanges } from "./AloCodeChanges";
import { AloCodeChecks, AloCodePublish, Consent } from "./AloCodePublish";
import { AloCodeSetup } from "./AloCodeSetup";
import { AloCodeSkills } from "./AloCodeSkills";
import "@/components/work/work.css";
import "./alo-code.css";

export function AloCodePage({ userId }: { userId: string }) {
  const state = useSyncExternalStore(
    aloCodeSession.subscribe,
    aloCodeSession.getState,
    aloCodeSession.getState,
  );
  const unsaved =
    state.busy === "running" ||
    state.busy === "publishing" ||
    (state.changes.length > 0 && !(state.published && state.work?.url));

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  return (
    <main className="alo-code-page work-page">
      <AppPageHeader
        title={<MiraModes active="code" name="Alo Code" />}
        subtitle="Ändert Code, du bestätigst"
      />
      {state.connection ? (
        <Work state={state} connection={state.connection} userId={userId} unsaved={unsaved} />
      ) : (
        <AloCodeSetup state={state} userId={userId} />
      )}
    </main>
  );
}

function Work({
  state,
  connection,
  userId,
  unsaved,
}: {
  state: AloCodeState;
  connection: NonNullable<AloCodeState["connection"]>;
  userId: string;
  unsaved: boolean;
}) {
  const [saved] = useState(() => readSetup(userId));
  const [task, setTask] = useState(() => taskForAloCode(userId));
  useEffect(clearTaskForAloCode, []);
  const offered = findFreeCodeModel(connection.models);
  // Every visit starts with the free model. A paid one is always a fresh decision.
  const [chosen, setChosen] = useState("");
  const own = connection.ai === "omniroute";
  const { choices, choice } = useMiraModels(userId, chosen);
  const model = own ? chosen || (offered ?? FREE_CODE_MODEL) : (choice?.id ?? "");
  const strong = useMemo(() => strongModels(connection.models, 6), [connection.models]);
  const others = useMemo(() => otherModels(connection.models, strong), [connection.models, strong]);
  const paid = own ? !isFreeCodeModel(model) : Boolean(choice?.paid);
  const paidModel = !paid ? null : own ? model : (choice?.name ?? model);
  const available = own ? connection.models.includes(model) : Boolean(choice);
  const [confirmed, setConfirmed] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);
  const [maxSteps, setMaxSteps] = useState(saved.maxSteps);
  const [thorough, setThorough] = useState(saved.thorough);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const id = useId();
  const running = state.busy === "running";
  const steps = own ? maxSteps : allowedSteps(choice, maxSteps);

  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!task.trim() || state.busy || !confirmed || !available) return;
    saveSetup(userId, { maxSteps, thorough });
    void aloCodeSession.run(task, { model, maxSteps, thorough, confirmed, paid, skills });
    setConfirmed(false);
    setSkills([]);
    setTask("");
  };

  const turns = useMemo(() => codeTurns(state.log), [state.log]);
  const modelField = own ? (
    <>
      <label htmlFor={`${id}-model`}>Modell</label>
      <select
        id={`${id}-model`}
        className="work-select"
        value={model}
        onChange={(event) => {
          setChosen(event.target.value);
          setConfirmed(false);
        }}
      >
        <optgroup label="Kostenlos">
          <option value={offered ?? FREE_CODE_MODEL}>{offered ?? FREE_CODE_MODEL}</option>
        </optgroup>
        {strong.length > 0 && (
          <optgroup label="Stark, kann Geld kosten">
            {strong.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label="Weitere, können Geld kosten">
            {others.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {!available && (
        <p role="status" className="code-hint">
          Dein Server bietet die kostenlose Route nicht an. Richte sie ein oder wähle ein anderes
          Modell.
        </p>
      )}
    </>
  ) : (
    <MiraModelField
      id={`${id}-model`}
      choices={choices}
      choice={choice}
      disabled={false}
      className="work-select"
      onChange={(next) => {
        setChosen(next);
        setConfirmed(false);
      }}
    />
  );
  const stepsField = (
    <>
      <label htmlFor={`${id}-steps`}>Höchstens</label>
      <select
        id={`${id}-steps`}
        className="work-select"
        value={maxSteps}
        onChange={(event) => {
          setMaxSteps(Number(event.target.value));
          setConfirmed(false);
        }}
      >
        {STEP_LIMITS.map((limit) => (
          <option key={limit} value={limit}>
            {limit} KI-Anfragen
          </option>
        ))}
      </select>
      {steps < maxSteps && (
        <p>
          Mit dem gemeinsamen Zugang sind es höchstens {steps}. Halte Aufträge klein oder nimm einen
          eigenen Schlüssel.
        </p>
      )}
      {own && (
        <label className="work-check">
          <input
            type="checkbox"
            checked={thorough}
            onChange={(event) => {
              setThorough(event.target.checked);
              setConfirmed(false);
            }}
          />
          Gründlich nachdenken (langsamer{paid && ", teurer"})
        </label>
      )}
    </>
  );
  const modelName = own ? model : choice?.name;

  return (
    <>
      <section className="code-place" aria-label="Verbindung">
        <span aria-hidden="true">
          <FolderGit2 />
        </span>
        <div>
          <h2>
            <PathText text={connection.repository} />
          </h2>
          <p>
            Basis {connection.baseBranch} · KI über {own ? connection.host : "Mira"}
            {state.tokens > 0 && ` · ${state.tokens.toLocaleString("de-DE")} Tokens`}
          </p>
        </div>
        <div className="work-buttons">
          {confirmEnd ? (
            <>
              <button type="button" onClick={() => aloCodeSession.end()}>
                Entwürfe verwerfen
              </button>
              <button type="button" onClick={() => setConfirmEnd(false)}>
                Zurück
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => (unsaved ? setConfirmEnd(true) : aloCodeSession.end())}
            >
              <LogOut aria-hidden="true" /> <span>Trennen</span>
            </button>
          )}
        </div>
        {connection.incomplete && (
          <p className="code-hint">
            Dieses Repository ist sehr groß. GitHub liefert nicht alle Dateien, der Agent sieht nur
            einen Teil.
          </p>
        )}
      </section>

      <Stages done={codeStage(state)} />

      <div className="work-body" data-split={turns.length > 0 || undefined}>
        {turns.length > 0 && (
          <div className="code-work">
            <ol className="work-turns" aria-label="Aufträge">
              {turns.map((turn, index) => {
                const last = index === turns.length - 1;
                const working = running && last;
                return (
                  <li key={turn.id} className="work-turn">
                    <p className="work-task">{turn.task}</p>
                    {working ? (
                      <WorkNow
                        title="Alo Code arbeitet"
                        steps={turn.steps}
                        waiting="Ich sehe mir das Repository an …"
                        startedAt={turn.startedAt}
                        requests={state.requests}
                        limit={state.limit}
                        onStop={aloCodeSession.stop}
                      />
                    ) : (
                      <>
                        {turn.answer && (
                          <section className="work-answer" aria-label="Ergebnis">
                            <p>{turn.answer}</p>
                          </section>
                        )}
                        {turn.closing && <p className="work-closing">{turn.closing}</p>}
                        <WorkSteps steps={turn.steps} time={turn.endedAt - turn.startedAt} />
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
            {state.changes.length > 0 && <AloCodeChanges state={state} />}
            {state.changes.length > 0 && !running && (
              <AloCodePublish state={state} baseBranch={connection.baseBranch} />
            )}
            {state.work?.url && state.published && !running && (
              <AloCodeChecks
                key={`${model} ${maxSteps} ${thorough}`}
                state={state}
                available={available}
                own={own}
                paidModel={paidModel}
                maxSteps={steps}
                onRepair={(includeLogs) =>
                  void aloCodeSession.repair(
                    { model, maxSteps, thorough, confirmed: true, paid, skills: ["ci"] },
                    includeLogs,
                  )
                }
              />
            )}
            {state.error && <Problem text={state.error} />}
            <p role="status" className="sr-only">
              {!running && "Der Auftrag ist zu Ende."}
            </p>
          </div>
        )}

        <div className="work-side">
          <form onSubmit={start} className="work-form">
            <label className="work-label" htmlFor={`${id}-task`}>
              {turns.length ? "Nächster Auftrag" : "Was soll Alo Code machen?"}
            </label>
            <textarea
              id={`${id}-task`}
              rows={running ? 2 : 3}
              maxLength={12_000}
              value={task}
              onChange={(event) => setTask(event.target.value)}
              placeholder={
                running
                  ? "Schreib ihn schon auf. Starten kannst du ihn danach."
                  : "Zum Beispiel: Füge der Startseite einen Dunkelmodus-Schalter hinzu."
              }
            />
            {!running && (
              <>
                {available ? (
                  <details className="work-choices">
                    <summary>
                      <SlidersHorizontal aria-hidden="true" />
                      <span>
                        <PathText text={modelName ?? ""} />
                        <small>
                          höchstens {steps} Anfragen{own && thorough && ", gründlich"}
                        </small>
                      </span>
                    </summary>
                    {modelField}
                    {stepsField}
                  </details>
                ) : (
                  modelField
                )}
                <AloCodeSkills chosen={skills} onChange={setSkills} />
                <p>
                  Beim Start liest der Agent passende Dateien und sendet sie{" "}
                  {own
                    ? `an dein OmniRoute (${connection.host}) sowie dessen Anbieter`
                    : `über Alo an ${choice?.paid ? "Google" : "OpenRouter"}`}
                  . Typische Schlüsseldateien sind gesperrt, Geheimnisse mitten im Code erkennt Alo
                  nicht sicher. Nimm nur ein Repository, dessen Inhalte du dafür freigeben darfst.
                  GitHub ändert sich erst nach deiner Bestätigung.
                  {own && " Die Einstellungen deines eigenen Servers kann Alo nicht prüfen."}
                </p>
                <Consent
                  checked={confirmed}
                  disabled={!available}
                  own={own}
                  paidModel={paidModel}
                  maxSteps={steps}
                  onChange={setConfirmed}
                />
                <div className="work-buttons" data-wide="">
                  <button
                    type="submit"
                    data-main=""
                    disabled={!task.trim() || state.busy !== null || !confirmed || !available}
                  >
                    <Play aria-hidden="true" /> Auftrag starten
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>
    </>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <p role="alert" className="work-error">
      {text}
    </p>
  );
}

/** Where the change is on its way to GitHub. */
function Stages({ done }: { done: number }) {
  return (
    <ol className="code-stages" aria-label="Wie weit die Änderung ist">
      {CODE_STAGES.map((name, index) => (
        <li
          key={name}
          data-state={index < done ? "done" : undefined}
          aria-current={index === done ? "step" : undefined}
        >
          <span aria-hidden="true">{index < done ? <Check /> : index + 1}</span>
          {name}
          {index < done && <span className="sr-only">, erledigt</span>}
        </li>
      ))}
    </ol>
  );
}
