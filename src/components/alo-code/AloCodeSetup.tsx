import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  CircleCheck,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Server,
  type LucideIcon,
} from "lucide-react";
import { RepositoryAccountStatus, useRepositoryAccount } from "./RepositoryAccountStatus";
import { AloCodeConnectionRetry } from "./AloCodeConnectionRetry";
import { MiraMark } from "@/components/mira/MiraMark";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { taskForAloCode } from "@/lib/alo-code/handoff";
import { tokenLink } from "@/lib/alo-code/github";
import { isGitHubAccountToken } from "@/lib/alo-code/github-account-request";
import {
  aloCodeSession,
  readSetup,
  type AiSource,
  type AloCodeState,
} from "@/lib/alo-code/session";

const SOURCES: ReadonlyArray<{
  ai: AiSource;
  name: string;
  about: string;
  Icon: LucideIcon | typeof MiraMark;
}> = [
  {
    ai: "mira",
    name: "Mit Mira",
    about: "Nutzt die Modelle, die du in Mira schon hast.",
    Icon: MiraMark,
  },
  {
    ai: "omniroute",
    name: "Mit eigenem OmniRoute",
    about: "Für weitere Modelle über deinen eigenen Server.",
    Icon: Server,
  },
];
const RIGHTS = [
  ["Contents", "Lesen und Schreiben"],
  ["Pull requests", "Lesen und Schreiben"],
  ["Actions", "Lesen, für die Testergebnisse"],
] as const;

function OwnServer({
  id,
  busy,
  baseUrl,
  apiKey,
  onBaseUrl,
  onApiKey,
}: {
  id: string;
  busy: boolean;
  baseUrl: string;
  apiKey: string;
  onBaseUrl: (value: string) => void;
  onApiKey: (value: string) => void;
}) {
  return (
    <>
      <p className="code-hint">
        OmniRoute verbindet Alo Code mit deinen eigenen Anbietern. Voreingestellt ist die kostenlose
        Route openrouter/free. Richte sie ohne kostenpflichtigen Fallback ein.
      </p>
      <label className="work-label" htmlFor={`${id}-url`}>
        Adresse
      </label>
      <input
        id={`${id}-url`}
        className="work-field"
        value={baseUrl}
        onChange={(event) => onBaseUrl(event.target.value)}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={busy}
      />
      <label className="work-label" htmlFor={`${id}-key`}>
        OmniRoute-API-Key
      </label>
      <input
        id={`${id}-key`}
        className="work-field"
        type="password"
        value={apiKey}
        onChange={(event) => onApiKey(event.target.value)}
        autoComplete="off"
        required
        disabled={busy}
      />
      <details className="work-fold">
        <summary>
          <span>So richtest du OmniRoute ein</span>
        </summary>
        <ol className="code-howto">
          <li>
            Installiere auf deinem Computer Node.js und danach OmniRoute:{" "}
            <code>npm install -g omniroute</code>
          </li>
          <li>
            Starte es mit <code>omniroute</code> und öffne <code>http://localhost:20128</code>.
          </li>
          <li>
            Verbinde dort ausschließlich die kostenlose Route openrouter/free ohne kostenpflichtigen
            Fallback und erstelle einen API-Key.
          </li>
          <li>
            Fragt der Browser nach Zugriff auf Geräte im lokalen Netzwerk, erlaube ihn. Safari
            blockiert die lokale Adresse; nimm dort Chrome, Edge oder eine https-Adresse.
          </li>
          <li>
            Am Handy brauchst du OmniRoute unter einer eigenen https-Adresse, denn „localhost“ wäre
            das Handy selbst.
          </li>
        </ol>
        <a
          className="code-link"
          href="https://github.com/cheaper-inference/OmniRoute#quick-start"
          target="_blank"
          rel="noreferrer"
        >
          Anleitung von OmniRoute <ExternalLink aria-hidden="true" />
        </a>
      </details>
    </>
  );
}

/** Two things are needed: something that thinks, and a place where the work happens. */
export function AloCodeSetup({ state, userId }: { state: AloCodeState; userId: string }) {
  const [saved] = useState(() => readSetup(userId));
  const [ai, setAi] = useState<AiSource>(saved.ai);
  const { choice } = useMiraModels(userId, "");
  const [baseUrl, setBaseUrl] = useState(saved.baseUrl);
  const [repository, setRepository] = useState(saved.repository);
  const repositoryEdited = useRef(false);
  const accountRepository = useRepositoryAccount(userId);
  const [apiKey, setApiKey] = useState("");
  const [githubToken, setGithubToken] = useState("");
  const [remember, setRemember] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const id = useId();
  const busy = state.busy !== null;
  const task = taskForAloCode(userId);
  useEffect(() => {
    if (!busy && !repositoryEdited.current && accountRepository.value !== null)
      setRepository(accountRepository.value);
  }, [accountRepository.value, busy]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void aloCodeSession.connect({
      userId,
      ai,
      baseUrl,
      apiKey,
      repository,
      githubToken,
      remember: remember && ai === "mira",
    });
  };

  return (
    <form onSubmit={submit} autoComplete="off" className="code-setup">
      {task && (
        <p className="work-task" role="status">
          <small>Dein Auftrag wartet im Chat</small>
          {task}
        </p>
      )}
      <section className="work-card" aria-labelledby={`${id}-ai`}>
        <h3 id={`${id}-ai`} className="code-step" data-step="1">
          Womit soll Alo Code denken?
        </h3>
        <div role="radiogroup" aria-labelledby={`${id}-ai`} className="code-options">
          {SOURCES.map(({ ai: source, name, about, Icon }) => (
            <label key={source} className="work-option" data-on={ai === source || undefined}>
              <span aria-hidden="true">
                <Icon />
              </span>
              <span>
                <strong>{name}</strong>
                <small>{about}</small>
              </span>
              <input
                type="radio"
                name={`${id}-ai`}
                checked={ai === source}
                disabled={busy}
                onChange={() => setAi(source)}
              />
            </label>
          ))}
        </div>
        {ai === "mira" ? (
          choice ? (
            <p className="code-ready">
              <CircleCheck aria-hidden="true" /> Bereit: {choice.name}
            </p>
          ) : (
            <MiraModelField
              id={`${id}-model`}
              choices={[]}
              choice={undefined}
              disabled={busy}
              className="work-select"
              onChange={() => {}}
            />
          )
        ) : (
          <OwnServer
            id={id}
            busy={busy}
            baseUrl={baseUrl}
            apiKey={apiKey}
            onBaseUrl={setBaseUrl}
            onApiKey={setApiKey}
          />
        )}
      </section>

      <section className="work-card" aria-labelledby={`${id}-github`}>
        <h3 id={`${id}-github`} className="code-step" data-step="2">
          Dein GitHub-Repository
        </h3>
        <label className="work-label" htmlFor={`${id}-repo`}>
          Repository
        </label>
        <input
          id={`${id}-repo`}
          className="work-field"
          value={repository}
          onChange={(event) => {
            repositoryEdited.current = true;
            setRepository(event.target.value);
          }}
          placeholder="name/repository"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={busy}
        />
        <RepositoryAccountStatus
          owner={userId}
          allowForget={!state.accountConnection}
          onAccountChoice={() => {
            repositoryEdited.current = false;
          }}
        />
        <p className="code-hint">
          Die Repository-Adresse wird im Konto gespeichert. Für automatische Verbindung kannst du
          den GitHub-Zugang ausdrücklich verschlüsselt im Konto speichern; sonst bleibt er nur in
          diesem Tab.
        </p>
        {ai === "mira" && saved.ai === "mira" && (
          <AloCodeConnectionRetry
            state={state}
            userId={userId}
            disabled={repositoryEdited.current || !!githubToken || !!apiKey}
          />
        )}
        <label className="work-label" htmlFor={`${id}-token`}>
          GitHub-Token
        </label>
        <input
          id={`${id}-token`}
          className="work-field"
          type="password"
          value={githubToken}
          onChange={(event) => setGithubToken(event.target.value)}
          autoComplete="off"
          aria-describedby={`${id}-token-help`}
          required
          disabled={busy}
        />
        {ai === "mira" && state.accountAvailable && (
          <label className="work-switch">
            <span>
              Automatisch wieder verbinden
              <small>
                Fine-grained GitHub-Token für dieses eine Repository verschlüsselt im Alo-Konto
                speichern. Jederzeit entfernbar.
              </small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={remember}
              disabled={busy}
              onChange={(event) => setRemember(event.target.checked)}
            />
          </label>
        )}
        {ai === "mira" &&
          remember &&
          githubToken.trim() &&
          !isGitHubAccountToken(githubToken.trim()) && (
            <p role="status" className="code-hint">
              Dieses Token kann nur im aktuellen Tab verwendet werden. Für die Kontospeicherung
              brauchst du ein Fine-grained GitHub-Token (github_pat_…). Erstelle es unten bei
              GitHub.
            </p>
          )}
        {state.accountConnection && (
          <div className="work-card">
            <p>Gespeicherter GitHub-Zugang: {state.accountConnection.repository}</p>
            {confirmForget ? (
              <div className="work-buttons">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (await aloCodeSession.forgetSaved(userId)) setConfirmForget(false);
                  }}
                >
                  Gespeicherten Zugang löschen
                </button>
                <button type="button" onClick={() => setConfirmForget(false)}>
                  Abbrechen
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                className="code-link"
                onClick={() => setConfirmForget(true)}
              >
                Gespeicherten Zugang entfernen
              </button>
            )}
          </div>
        )}
        <div className="code-token">
          <p id={`${id}-token-help`}>
            <strong>Noch kein Token?</strong> Der Knopf öffnet GitHub mit den nötigen Rechten und 30
            Tagen Laufzeit. Wähle dort nur noch dieses eine Repository aus.
          </p>
          <details className="work-fold">
            <summary>
              <span>Diese Rechte braucht es</span>
            </summary>
            <dl>
              {RIGHTS.map(([name, right]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{right}</dd>
                </div>
              ))}
            </dl>
          </details>
          <div className="work-buttons" data-wide="">
            <a href={tokenLink(repository)} target="_blank" rel="noreferrer">
              <KeyRound aria-hidden="true" /> Token bei GitHub erstellen
            </a>
          </div>
        </div>
      </section>

      <div className="code-connect">
        {state.error && (
          <p role="alert" className="work-error">
            {state.error}
          </p>
        )}
        <div className="work-buttons" data-wide="">
          <button type="submit" data-main="" disabled={busy}>
            {busy && <LoaderCircle className="code-turning" aria-hidden="true" />}
            {state.busy === "connecting" ? "Verbinde …" : "Verbinden"}
          </button>
        </div>
        <p className="code-safe">
          <LockKeyhole aria-hidden="true" />
          <span>
            {ai === "mira"
              ? remember
                ? "Alo speichert den GitHub-Zugang verschlüsselt im Konto. Automatisch wird nur das Repository geöffnet; Aufträge und Pull Requests brauchen weiterhin deine Bestätigung."
                : "Ohne Kontospeicherung bleibt das Token nur in diesem Tab und ist nach dem Neuladen oder Abmelden weg."
              : "Dein Browser spricht direkt mit OmniRoute und GitHub. Beide Schlüssel bleiben nur in diesem Tab, gehen nicht an Alo und sind nach dem Neuladen oder Abmelden weg."}
          </span>
        </p>
      </div>
    </form>
  );
}
