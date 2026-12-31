import { RepositoryAccountStatus } from "./RepositoryAccountStatus";
import { Link } from "@tanstack/react-router";
import { FolderGit2, LogOut, MessageCircle } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { MiraModelField } from "@/components/mira/MiraModelField";
import { PathText } from "@/components/work/WorkSteps";
import {
  aloCodeSession,
  readSetup,
  saveSetup,
  STEP_LIMITS,
  type AloCodeState,
} from "@/lib/alo-code/session";
import { allowedSteps } from "@/lib/mira-model";
import { keepWork } from "@/lib/work-memory";
import { AloCodeSetup } from "./AloCodeSetup";
import { hasUnsavedWork } from "./unsaved";
import { useCodeModel } from "./use-code-model";
import "@/components/work/work.css";
import "./alo-code.css";

/** Where Alo Code works and what it thinks with. The chat only shows what is set here. */
export function AloCodeSettings({ userId }: { userId: string }) {
  const state = useSyncExternalStore(
    aloCodeSession.subscribe,
    aloCodeSession.getState,
    aloCodeSession.getState,
  );
  useEffect(() => {
    void aloCodeSession.autoConnect(userId);
  }, [userId]);
  return (
    <div className="work-page alo-code-page work-setup">
      {state.connection ? (
        <Connected state={state} connection={state.connection} userId={userId} />
      ) : (
        <AloCodeSetup state={state} userId={userId} />
      )}
    </div>
  );
}

function Connected({
  state,
  connection,
  userId,
}: {
  state: AloCodeState;
  connection: NonNullable<AloCodeState["connection"]>;
  userId: string;
}) {
  const { own, model, available, choice, choices, unavailable, free, strong, others, paid } =
    useCodeModel(userId, connection);
  const [{ maxSteps, thorough }, setSaved] = useState(() => readSetup(userId));
  const [confirmEnd, setConfirmEnd] = useState(false);
  const id = useId();
  const steps = own ? maxSteps : allowedSteps(choice, maxSteps);
  const save = (change: { maxSteps?: number; thorough?: boolean }) => {
    saveSetup(userId, change);
    setSaved((before) => ({ ...before, ...change }));
  };
  const choose = (next: string) => keepWork(userId, "code", { model: next });
  return (
    <>
      <section className="code-place" aria-label="Verbindung">
        <span aria-hidden="true">
          <FolderGit2 />
        </span>
        <div>
          <h3>
            <PathText text={connection.repository} />
          </h3>
          <p>
            Basis {connection.baseBranch} · KI über {own ? connection.host : "Mira"}
            {state.tokens > 0 && ` · ${state.tokens.toLocaleString("de-DE")} Tokens`}
          </p>
        </div>
        <RepositoryAccountStatus owner={userId} active={connection.repository} />
        {state.accountConnection && (
          <p role="status" className="code-hint">
            GitHub-Zugang im Konto gespeichert: {state.accountConnection.repository}. Alo Code
            verbindet sich beim nächsten Öffnen automatisch, wenn der Zugang gültig ist.
          </p>
        )}
        {state.error && (
          <p role="alert" className="work-error">
            {state.error}
          </p>
        )}
        {connection.incomplete && (
          <p className="code-hint">
            Dieses Repository ist sehr groß. GitHub liefert nicht alle Dateien, der Agent sieht nur
            einen Teil.
          </p>
        )}
        <div className="work-buttons" data-wide="">
          {confirmEnd ? (
            <>
              <button
                type="button"
                disabled={state.busy !== null}
                onClick={() => void aloCodeSession.disconnect(userId)}
              >
                Entwürfe verwerfen
              </button>
              <button type="button" onClick={() => setConfirmEnd(false)}>
                Zurück
              </button>
            </>
          ) : (
            <>
              <Link to="/alo-code" data-main="">
                <MessageCircle aria-hidden="true" /> Zum Chat
              </Link>
              <button
                type="button"
                disabled={state.busy !== null}
                onClick={() =>
                  hasUnsavedWork(state)
                    ? setConfirmEnd(true)
                    : void aloCodeSession.disconnect(userId)
                }
              >
                <LogOut aria-hidden="true" />{" "}
                {state.accountConnection ? "Trennen und Konto-Zugang entfernen" : "Trennen"}
              </button>
            </>
          )}
        </div>
      </section>
      <div>
        {own ? (
          <>
            <label htmlFor={`${id}-model`}>Modell</label>
            <select
              id={`${id}-model`}
              className="work-select"
              value={model}
              onChange={(event) => choose(event.target.value)}
            >
              <optgroup label="Kostenlos">
                <option value={free}>{free}</option>
              </optgroup>
              {[
                { label: "Stark, kann Geld kosten", names: strong },
                { label: "Weitere, können Geld kosten", names: others },
              ].map(
                ({ label, names }) =>
                  names.length > 0 && (
                    <optgroup key={label} label={label}>
                      {names.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  ),
              )}
            </select>
            {!available && (
              <p role="status">
                Dein Server bietet die kostenlose Route nicht an. Richte sie ein oder wähle ein
                anderes Modell.
              </p>
            )}
          </>
        ) : (
          <MiraModelField
            id={`${id}-model`}
            choices={choices}
            choice={choice}
            unavailable={unavailable}
            disabled={false}
            className="work-select"
            onChange={choose}
          />
        )}
        {paid && (
          <p>
            Kann Geld kosten. Alo Code fragt dich vor jedem Auftrag. Nach dem Neuladen beginnt es
            wieder ohne diese Wahl.
          </p>
        )}
      </div>
      <div>
        <label htmlFor={`${id}-steps`}>Höchstens so viele Anfragen je Auftrag</label>
        <select
          id={`${id}-steps`}
          className="work-select"
          value={maxSteps}
          onChange={(event) => save({ maxSteps: Number(event.target.value) })}
        >
          {STEP_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit} KI-Anfragen
            </option>
          ))}
        </select>
        {steps < maxSteps && (
          <p>
            Mit dem gemeinsamen Zugang sind es höchstens {steps}. Halte Aufträge klein oder nimm
            einen eigenen Schlüssel.
          </p>
        )}
      </div>
      {own && (
        <label className="work-switch">
          <span>
            Gründlich nachdenken
            <small>Langsamer{paid && " und teurer"}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={thorough}
            onChange={(event) => save({ thorough: event.target.checked })}
          />
        </label>
      )}
    </>
  );
}
