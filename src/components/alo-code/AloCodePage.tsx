import { Check, FolderGit2, GraduationCap, Settings2, HardDriveDownload } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CityLand } from "@/components/alo/HorizonScenes";
import { MiraAnswerText } from "@/components/mira/MiraAnswerText";
import { MiraModelField } from "@/components/mira/MiraModelField";
import { WorkAsk, WorkChat, WorkSettingsLink } from "@/components/work/WorkChat";
import { WorkNow } from "@/components/work/WorkNow";
import { PathText, WorkSteps } from "@/components/work/WorkSteps";
import { aloCodeSession, readSetup, type AloCodeState } from "@/lib/alo-code/session";
import { ALO_CODE_CONTINUE_TASK } from "@/lib/alo-code/resume";
import { CODE_SKILLS } from "@/lib/alo-code/skills";
import { CODE_STAGES, codeStage, codeTurns } from "@/lib/alo-code/turns";
import { allowedSteps } from "@/lib/mira-model";
import { useWorkMemory } from "@/lib/use-work-memory";
import { keepWork } from "@/lib/work-memory";
import { AloCodeChanges } from "./AloCodeChanges";
import { AloCodeConnectionRetry } from "./AloCodeConnectionRetry";
import { AloCodeDraftBackup } from "./AloCodeDraftBackup";
import { AloCodeChecks, AloCodePublish } from "./AloCodePublish";
import { AloCodeSkills } from "./AloCodeSkills";
import { hasUnsavedWork } from "./unsaved";
import { useCodeModel } from "./use-code-model";
import "./alo-code.css";

export function AloCodePage({ userId }: { userId: string }) {
  const state = useSyncExternalStore(
    aloCodeSession.subscribe,
    aloCodeSession.getState,
    aloCodeSession.getState,
  );
  const { connection } = state;
  const { draft } = useWorkMemory(userId, "code");
  const { own, model, name, paid, paidModel, available, choice, unavailable } = useCodeModel(
    userId,
    connection,
  );
  const [{ maxSteps, thorough }] = useState(() => readSetup(userId));
  const [asking, setAsking] = useState<string | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const turns = useMemo(() => codeTurns(state.log), [state.log]);
  const running = state.busy === "running";
  const steps = own ? maxSteps : allowedSteps(choice, maxSteps);
  const unsaved = hasUnsavedWork(state);
  const pinned = CODE_SKILLS.filter((skill) => skills.includes(skill.id));

  useEffect(() => {
    void aloCodeSession.autoConnect(userId);
  }, [userId]);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const write = (text: string) => {
    keepWork(userId, "code", { draft: text });
    // A yes belongs to the task it was asked for.
    setAsking(null);
  };
  const prepareResume = () => {
    if (
      !connection ||
      state.busy ||
      !state.interruption ||
      state.interruption === "repair" ||
      draft.trim()
    )
      return;
    write(ALO_CODE_CONTINUE_TASK);
    // Never call a provider here. Explicit file/model consent is required again.
    if (available) setAsking(model);
  };
  const start = () => {
    if (!draft.trim() || state.busy || !available || asking !== model) return;
    void aloCodeSession.run(draft, {
      model,
      maxSteps,
      thorough,
      confirmed: true,
      paid,
      skills,
    });
    write("");
    setSkills([]);
  };

  return (
    <>
      <WorkChat
        mode="code"
        name="Alo Code"
        className="alo-code-page"
        info={
          connection ? (
            <>
              {connection.repository}
              {name && ` · ${name}`}
            </>
          ) : state.busy === "connecting" ? (
            "Verbinde Repository …"
          ) : (
            "Noch nicht verbunden"
          )
        }
        picture={<CityLand />}
        greeting="Woran arbeiten wir?"
        welcome={
          !connection && state.busy === "connecting" ? (
            <p role="status">Gespeicherten GitHub-Zugang prüfen …</p>
          ) : !connection ? (
            <>
              {readSetup(userId).ai === "mira" && (
                <AloCodeConnectionRetry state={state} userId={userId} />
              )}
              <WorkSettingsLink mode="code" className="work-hint">
                <FolderGit2 aria-hidden="true" /> Repository verbinden
              </WorkSettingsLink>
            </>
          ) : (
            !available &&
            (own ? (
              <p>
                Dein Server bietet die kostenlose Route nicht an. Richte sie ein oder wähle in den
                Einstellungen ein anderes Modell.
              </p>
            ) : (
              <MiraModelField
                id="code-model"
                choices={[]}
                unavailable={unavailable}
                choice={undefined}
                disabled
                className="work-select"
                onChange={() => {}}
              />
            ))
          )
        }
        latest={turns.at(-1)?.id ?? null}
        running={running}
        draft={draft}
        label={turns.length ? "Nächster Auftrag" : "Was soll Alo Code machen?"}
        placeholder={running ? "Schon mal aufschreiben …" : "Was soll ich ändern?"}
        canSend={Boolean(draft.trim() && connection && available && !state.busy)}
        onDraft={write}
        onSend={() => setAsking(model)}
        onStop={aloCodeSession.stop}
        menu={(close) => (
          <>
            <button
              type="button"
              onClick={() => {
                close();
                setChoosing(true);
              }}
            >
              <GraduationCap aria-hidden="true" /> Skills vorgeben
            </button>
            {connection && (
              <button
                type="button"
                disabled={state.busy !== null}
                onClick={() => {
                  close();
                  setShowBackup(true);
                }}
              >
                <HardDriveDownload aria-hidden="true" /> Entwurf sichern / öffnen
              </button>
            )}
            <WorkSettingsLink mode="code">
              <Settings2 aria-hidden="true" /> Repository und Modell
            </WorkSettingsLink>
          </>
        )}
        above={
          <>
            {pinned.length > 0 && (
              <p className="work-note">
                Fest gewählt: {pinned.map((skill) => skill.name).join(", ")}
              </p>
            )}
            {asking === model && connection && (
              <WorkAsk
                title="Dateien für diesen Auftrag freigeben?"
                yes="Erlauben und starten"
                onYes={start}
                onNo={() => setAsking(null)}
              >
                <p>
                  Alo Code liest passende Dateien aus{" "}
                  <strong>
                    <PathText text={connection.repository} />
                  </strong>{" "}
                  und sendet sie{" "}
                  {own
                    ? `an dein OmniRoute (${connection.host}) sowie dessen Anbieter`
                    : `über Alo an ${choice?.provider.id === "google" ? "Google Gemini" : "OpenRouter"}`}
                  . Typische Schlüsseldateien sind gesperrt, Geheimnisse mitten im Code erkennt Alo
                  nicht sicher. GitHub ändert sich erst nach deiner Bestätigung.
                </p>
                {turns.length > 0 && (
                  <p>
                    Bei einem weiteren Auftrag werden auch der bisherige Arbeitsverlauf und bereits
                    gelesene Dateiausschnitte an den jetzt gewählten Anbieter übertragen. Vorhandene
                    Entwürfe bleiben erhalten; ein neues bestätigtes Schrittbudget gilt.
                  </p>
                )}
                {paidModel ? (
                  <p>
                    Mögliche Kosten für <strong>{paidModel}</strong> trägst du selbst. Es sind bis
                    zu {steps} Anfragen. Alo kennt den Preis nicht, er steht bei deinem KI-Anbieter.
                  </p>
                ) : (
                  own && (
                    <p>
                      Deine Route muss kostenlos und ohne kostenpflichtigen Fallback eingerichtet
                      sein. Die Einstellungen deines Servers kann Alo nicht prüfen.
                    </p>
                  )
                )}
              </WorkAsk>
            )}
          </>
        }
        note={running && "Läuft weiter, während du in Alo etwas anderes ansiehst."}
      >
        {turns.length > 0 && connection && (
          <>
            <ol className="work-turns" aria-label="Aufträge">
              {turns.map((turn, index) => (
                <li key={turn.id} className="work-turn" data-turn="">
                  <p className="work-task">{turn.task}</p>
                  {running && index === turns.length - 1 ? (
                    <WorkNow
                      title="Alo Code arbeitet"
                      steps={turn.steps}
                      waiting="Ich sehe mir das Repository an …"
                      startedAt={turn.startedAt}
                      requests={state.requests}
                      limit={state.limit}
                    />
                  ) : (
                    <>
                      {turn.answer && (
                        <section
                          className="work-answer"
                          aria-label={
                            state.interruption && index === turns.length - 1
                              ? "Zwischenstand"
                              : "Ergebnis"
                          }
                        >
                          <MiraAnswerText text={turn.answer} headingStartLevel={2} />
                        </section>
                      )}
                      {turn.closing && <p className="work-closing">{turn.closing}</p>}
                      <WorkSteps steps={turn.steps} time={turn.endedAt - turn.startedAt} />
                    </>
                  )}
                </li>
              ))}
            </ol>
            <Stages done={codeStage(state)} />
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
                    {
                      model,
                      maxSteps,
                      thorough,
                      confirmed: true,
                      paid,
                      skills: ["ci"],
                    },
                    includeLogs,
                  )
                }
              />
            )}
          </>
        )}
        {connection && showBackup && (
          <AloCodeDraftBackup userId={userId} state={state} onClose={() => setShowBackup(false)} />
        )}
        {state.error && (
          <p role="alert" className="work-error">
            {state.error}
          </p>
        )}
        {connection && !state.busy && state.interruption && turns.length > 0 && (
          <section className="work-card space-y-3" aria-label="Auftrag fortsetzen">
            <h2>Auftrag unterbrochen</h2>
            <p className="text-sm text-muted-foreground">
              {state.requests} von {state.limit} Modellschritten versucht. Der Arbeitsverlauf und
              vorhandene Entwürfe bleiben in dieser geöffneten Sitzung erhalten.
            </p>
            <p className="text-sm">
              {state.interruption === "repair"
                ? "Die vertraulichen Prüfprotokolle der abgebrochenen Reparatur wurden wie vorgesehen verworfen. Entwürfe bleiben erhalten; beschreibe den nächsten Reparaturschritt oder gib die Prüfprotokolle erneut frei."
                : state.interruption === "error"
                  ? "Bei einem Anbieterlimit warte, bis wieder Anfragen möglich sind, oder wähle selbst ein anderes verfügbares Modell."
                  : "Du kannst den bisherigen Auftrag mit einem neuen bestätigten Schrittbudget fortsetzen."}{" "}
              Alo wechselt nicht automatisch und sendet nichts ohne deine Bestätigung.
            </p>
            {state.changes.length > 0 && !showBackup && (
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium"
                onClick={() => setShowBackup(true)}
              >
                Entwurf als Datei sichern
              </button>
            )}
            {state.interruption === "repair" ? null : !draft.trim() ? (
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border px-3 py-2 text-sm font-medium"
                onClick={prepareResume}
              >
                Auftrag fortsetzen
              </button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Der Text im Eingabefeld bleibt erhalten. Du kannst ihn absenden und den Auftrag
                bestätigen oder ändern.
              </p>
            )}
          </section>
        )}
        <p role="status" className="sr-only">
          {!running &&
            turns.length > 0 &&
            (state.interruption ? "Der Auftrag ist unterbrochen." : "Der Auftrag ist zu Ende.")}
        </p>
      </WorkChat>
      {choosing && (
        <AloCodeSkills chosen={skills} onChange={setSkills} onClose={() => setChoosing(false)} />
      )}
    </>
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
