import { useId, useRef, useState } from "react";
import {
  CircleCheck,
  CircleX,
  Clock3,
  ExternalLink,
  FlaskConical,
  GitPullRequest,
  LoaderCircle,
  Wrench,
} from "lucide-react";
import { celebrate } from "@/lib/alo-alive";
import { aloCodeSession, type AloCodeState } from "@/lib/alo-code/session";

/** Creates the pull request, or adds to it. Only from here, and only after a click. */
export function AloCodePublish({ state, baseBranch }: { state: AloCodeState; baseBranch: string }) {
  const task = state.log.find((entry) => entry.kind === "task")?.text ?? "";
  const [title, setTitle] = useState(() => task.split("\n")[0].slice(0, 70));
  const [body, setBody] = useState(
    () => `${task}\n\nMit Alo Code erstellt. Tests wurden vom Agenten nicht ausgeführt.`,
  );
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const { work } = state;
  const done = Boolean(work?.url && state.published);
  return (
    <section className="work-card" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} ref={heading}>
        {done ? "Dein Pull Request ist da" : "Auf GitHub"}
      </h2>
      {work && (
        <div role="status" className="work-buttons">
          {work.url ? (
            <a href={work.url} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" /> Pull Request öffnen
            </a>
          ) : (
            `Der Branch ${work.branch} ist angelegt, der Pull Request fehlt noch.`
          )}
        </div>
      )}
      {!done && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const before = work?.url;
            void aloCodeSession.publish(title, body).then(() => {
              const now = aloCodeSession.getState();
              if (!before && now.work?.url && now.published) celebrate(heading.current);
            });
          }}
        >
          <label className="work-label" htmlFor={`${id}-title`}>
            Titel der Änderung
          </label>
          <input
            id={`${id}-title`}
            className="work-field"
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
          {!work?.url && (
            <details className="work-fold">
              <summary>
                <span>Beschreibung ansehen und ändern</span>
              </summary>
              <label className="sr-only" htmlFor={`${id}-body`}>
                Beschreibung
              </label>
              <textarea
                id={`${id}-body`}
                className="work-field"
                rows={4}
                maxLength={20_000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </details>
          )}
          <p className="code-hint">
            {work?.url
              ? `Fügt dem Pull Request einen weiteren Commit hinzu.`
              : `Legt einen neuen Branch und einen Pull Request gegen ${baseBranch} an. ${baseBranch} selbst bleibt unverändert, bis du zusammenführst.`}
          </p>
          <div className="work-buttons" data-wide="">
            <button type="submit" data-main="" disabled={state.busy !== null || !title.trim()}>
              {state.busy === "publishing" ? (
                <LoaderCircle className="code-turning" aria-hidden="true" />
              ) : (
                <GitPullRequest aria-hidden="true" />
              )}
              {state.busy === "publishing"
                ? "Sende an GitHub …"
                : work?.url
                  ? "Pull Request aktualisieren"
                  : "Pull Request erstellen"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const CHECK_STATES = {
  failed: { icon: CircleX, label: "Fehlgeschlagen" },
  running: { icon: Clock3, label: "Läuft noch" },
  passed: { icon: CircleCheck, label: "Bestanden" },
} as const;

/** Asked again for every task, because each one sends files and uses the person's own provider. */
export function Consent({
  own,
  checked,
  disabled,
  paidModel,
  maxSteps,
  onChange,
}: {
  own: boolean;
  checked: boolean;
  disabled: boolean;
  /** Null for the free route. */
  paidModel: string | null;
  maxSteps: number;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="work-consent">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        {paidModel ? (
          <>
            Ich erlaube die Dateiübertragung für diesen Auftrag und bezahle mögliche Kosten für{" "}
            <strong>{paidModel}</strong> selbst. Es sind bis zu {maxSteps} Anfragen. Alo kennt den
            Preis nicht, er steht bei meinem KI-Anbieter.
          </>
        ) : !own ? (
          "Ich erlaube die Dateiübertragung für diesen Auftrag."
        ) : (
          <>
            Ich erlaube die Dateiübertragung für diesen Auftrag und habe eine kostenlose Route ohne
            kostenpflichtigen Fallback eingerichtet.
          </>
        )}
      </span>
    </label>
  );
}

/** What GitHub Actions says about the change, asked once per click. */
export function AloCodeChecks({
  state,
  own,
  available,
  paidModel,
  maxSteps,
  onRepair,
}: {
  own: boolean;
  state: AloCodeState;
  available: boolean;
  paidModel: string | null;
  maxSteps: number;
  /** Only called once the person agreed to this task. */
  onRepair: (includeLogs: boolean) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const id = useId();
  const { checks } = state;
  const [includeLogs, setIncludeLogs] = useState(false);
  const logs = checks?.filter((job) => job.state === "failed" && job.log) ?? [];
  const failed = checks?.some((job) => job.state === "failed");
  const running = checks?.some((job) => job.state === "running");
  return (
    <section className="work-card" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Tests auf GitHub</h2>
      <p className="code-hint" role="status">
        {!checks
          ? "Hat dein Repository Tests in GitHub Actions, siehst du hier, ob die Änderung sie besteht."
          : !checks.length
            ? "Für diese Änderung läuft bei GitHub noch keine Prüfung. Vielleicht startet sie gleich."
            : failed
              ? "Mindestens eine Prüfung ist fehlgeschlagen."
              : running
                ? "Einige Prüfungen laufen noch."
                : "Alle Prüfungen sind bestanden."}
      </p>
      {!!checks?.length && (
        <ul className="code-checks">
          {checks.map((job, index) => {
            const { icon: Icon, label } = CHECK_STATES[job.state];
            return (
              <li key={`${job.name}-${index}`} data-state={job.state}>
                <Icon aria-hidden="true" />
                <span>
                  {job.name}
                  <small>
                    {label}
                    {job.steps.length > 0 && `: ${job.steps.join(", ")}`}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {failed && (
        <>
          <p className="code-hint">
            „Fehler beheben lassen“ startet einen neuen Auftrag. Standardmäßig erhält der
            KI-Anbieter nur die Namen und fehlgeschlagenen Schritte der Prüfungen.
          </p>
          {logs.length > 0 && (
            <div>
              <details className="work-fold">
                <summary>
                  <span>Prüfprotokolle ansehen</span>
                </summary>
                {logs.map((job, index) => (
                  <div key={`${job.name}-${index}`} className="code-log">
                    <p>{job.name}</p>
                    <pre tabIndex={0}>{job.log}</pre>
                  </div>
                ))}
              </details>
              <label className="work-consent">
                <input
                  type="checkbox"
                  checked={includeLogs}
                  disabled={state.busy !== null || !available}
                  onChange={(event) => setIncludeLogs(event.target.checked)}
                />
                <span>
                  Ich habe die Protokolle auf Zugangsdaten und private Informationen geprüft und
                  erlaube ihre Übermittlung für diesen Auftrag.
                </span>
              </label>
            </div>
          )}
          <Consent
            own={own}
            checked={confirmed}
            disabled={state.busy !== null || !available}
            paidModel={paidModel}
            maxSteps={maxSteps}
            onChange={setConfirmed}
          />
        </>
      )}
      <div className="work-buttons">
        {failed && (
          <button
            type="button"
            data-main=""
            disabled={state.busy !== null || !confirmed || !available}
            onClick={() => {
              onRepair(includeLogs && logs.length > 0);
              setConfirmed(false);
              setIncludeLogs(false);
            }}
          >
            <Wrench aria-hidden="true" /> Fehler beheben lassen
          </button>
        )}
        <button
          type="button"
          disabled={state.busy !== null}
          onClick={() => {
            setConfirmed(false);
            setIncludeLogs(false);
            void aloCodeSession.check();
          }}
        >
          <FlaskConical aria-hidden="true" />
          {state.busy === "checking"
            ? "Frage GitHub …"
            : checks
              ? "Neu abfragen"
              : "Testergebnisse ansehen"}
        </button>
      </div>
    </section>
  );
}
